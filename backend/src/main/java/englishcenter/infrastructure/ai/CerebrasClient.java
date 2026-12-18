package englishcenter.infrastructure.ai;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * OpenAI-compatible client for Cerebras Inference (text + vision) with round-robin
 * multi-key rotation, per-key cooldown on 429/401/403/5xx/network errors,
 * reasoning disabled for low latency/token savings, and automatic model fallback.
 * API keys are never written to logs.
 */
@Component
public class CerebrasClient {
    private static final Logger log = LoggerFactory.getLogger(CerebrasClient.class);
    private static final List<String> PREFERRED_MODELS = List.of(
            "qwen-3.8-27b", "gpt-oss-120b", "inkling-2-small", "llama-3.3-70b", "llama3.1-8b");
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(25);
    private static final Duration MODEL_CACHE_TTL = Duration.ofHours(1);

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(6))
            .build();
    private final ObjectMapper mapper;
    private final Clock clock;
    private final String baseUrl;
    private final String configuredModel;
    private final List<String> apiKeys;
    private final Instant[] cooldownUntil;
    private final AtomicInteger rotationCursor = new AtomicInteger(0);
    private final AtomicReference<CachedModel> discoveredModel = new AtomicReference<>();

    private record CachedModel(String modelId, Instant expiresAt) {}

    public CerebrasClient(
            ObjectMapper mapper,
            Clock clock,
            @Value("${app.cerebras.base-url:https://api.cerebras.ai/v1}") String baseUrl,
            @Value("${app.cerebras.model:qwen-3.8-27b}") String model,
            @Value("${app.cerebras.key-1:}") String key1,
            @Value("${app.cerebras.key-2:}") String key2,
            @Value("${app.cerebras.key-3:}") String key3,
            @Value("${app.cerebras.extra-keys:}") String extraKeys) {
        this.mapper = mapper;
        this.clock = clock;
        this.baseUrl = baseUrl == null ? "" : baseUrl.strip().replaceAll("/+$", "");
        this.configuredModel = model == null || model.isBlank() ? "qwen-3.8-27b" : model.strip();

        var unique = new LinkedHashSet<String>();
        addKey(unique, key1);
        addKey(unique, key2);
        addKey(unique, key3);
        if (extraKeys != null && !extraKeys.isBlank()) {
            for (String part : extraKeys.split("[,;\\s]+")) {
                addKey(unique, part);
            }
        }
        this.apiKeys = List.copyOf(unique);
        this.cooldownUntil = new Instant[this.apiKeys.size()];
        for (int i = 0; i < this.cooldownUntil.length; i++) {
            this.cooldownUntil[i] = Instant.EPOCH;
        }
    }

    public boolean isConfigured() {
        return !apiKeys.isEmpty() && !baseUrl.isBlank();
    }

    public int keyCount() {
        return apiKeys.size();
    }

    public Optional<String> completeText(String systemPrompt, String userPrompt, int maxTokens) {
        return executeMessages(List.of(
                Map.of("role", "system", "content", systemPrompt),
                Map.of("role", "user", "content", userPrompt)), maxTokens);
    }

    public Optional<String> completeJson(String systemPrompt, String userPrompt, int maxTokens) {
        return completeText(systemPrompt, userPrompt, maxTokens);
    }

    public Optional<String> completeVision(String systemPrompt, String userPrompt, String dataUrl, int maxTokens) {
        if (dataUrl == null || !dataUrl.startsWith("data:image/")) {
            return Optional.empty();
        }
        List<Map<String, Object>> userContent = List.of(
                Map.of("type", "text", "text", userPrompt),
                Map.of("type", "image_url", "image_url", Map.of("url", dataUrl)));
        return executeMessages(List.of(
                Map.of("role", "system", "content", systemPrompt),
                Map.of("role", "user", "content", userContent)), maxTokens);
    }

    private Optional<String> executeMessages(List<Map<String, Object>> messages, int maxTokens) {
        if (!isConfigured()) {
            return Optional.empty();
        }
        int total = apiKeys.size();
        int start = Math.floorMod(rotationCursor.getAndIncrement(), total);
        String activeModel = currentModel();
        boolean retriedModelDiscovery = false;

        List<Integer> order = buildAttemptOrder(start, total);
        for (int slot : order) {
            String key = apiKeys.get(slot);
            var outcome = invokeChat(slot, key, activeModel, messages, maxTokens, true);
            if (outcome.content() != null) {
                return Optional.of(stripCodeFence(outcome.content()));
            }
            // Retry once without disable_reasoning if a model rejects that parameter with HTTP 400
            if (outcome.statusCode() == 400) {
                var retryPlain = invokeChat(slot, key, activeModel, messages, maxTokens, false);
                if (retryPlain.content() != null) {
                    return Optional.of(stripCodeFence(retryPlain.content()));
                }
            }
            if (outcome.statusCode() == 404 && !retriedModelDiscovery) {
                retriedModelDiscovery = true;
                String fallback = discoverAvailableModel(key);
                if (fallback != null && !fallback.equals(activeModel)) {
                    activeModel = fallback;
                    var retry = invokeChat(slot, key, activeModel, messages, maxTokens, true);
                    if (retry.content() != null) {
                        return Optional.of(stripCodeFence(retry.content()));
                    }
                }
            }
        }
        return Optional.empty();
    }

    private record CallOutcome(int statusCode, String content) {}

    private CallOutcome invokeChat(int slot, String key, String model,
            List<Map<String, Object>> messages, int maxTokens, boolean disableReasoning) {
        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("model", model);
            payload.put("temperature", 0.0);
            payload.put("max_tokens", Math.max(128, Math.min(maxTokens, 4096)));
            if (disableReasoning) {
                payload.put("disable_reasoning", true);
            }
            payload.put("messages", messages);

            String body = mapper.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + "/chat/completions"))
                    .timeout(REQUEST_TIMEOUT)
                    .header("Authorization", "Bearer " + key)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();

            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            int status = response.statusCode();
            if (status >= 200 && status < 300) {
                JsonNode root = mapper.readTree(response.body());
                JsonNode content = root.path("choices").path(0).path("message").path("content");
                if (content.isString() && !content.asString().isBlank()) {
                    return new CallOutcome(status, content.asString().strip());
                }
                return new CallOutcome(status, null);
            }
            applyCooldown(slot, status);
            log.warn("Cerebras key slot #{} returned HTTP {} for model {}", slot + 1, status, model);
            return new CallOutcome(status, null);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return new CallOutcome(0, null);
        } catch (IOException ex) {
            markCooldown(slot, Duration.ofSeconds(15));
            log.warn("Cerebras key slot #{} network error: {}", slot + 1, ex.getClass().getSimpleName());
            return new CallOutcome(0, null);
        } catch (RuntimeException ex) {
            log.warn("Cerebras key slot #{} parse/runtime error: {}", slot + 1, ex.getClass().getSimpleName());
            return new CallOutcome(0, null);
        }
    }

    private String currentModel() {
        CachedModel cached = discoveredModel.get();
        if (cached != null && cached.expiresAt().isAfter(clock.instant())) {
            return cached.modelId();
        }
        return configuredModel;
    }

    private String discoverAvailableModel(String key) {
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + "/models"))
                    .timeout(Duration.ofSeconds(8))
                    .header("Authorization", "Bearer " + key)
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                return null;
            }
            JsonNode data = mapper.readTree(response.body()).path("data");
            if (!data.isArray() || data.isEmpty()) {
                return null;
            }
            List<String> available = new ArrayList<>();
            for (JsonNode item : data) {
                String id = item.path("id").asString("");
                if (!id.isBlank()) {
                    available.add(id.strip());
                }
            }
            if (available.isEmpty()) {
                return null;
            }
            String chosen = PREFERRED_MODELS.stream()
                    .filter(available::contains)
                    .findFirst()
                    .orElse(available.getFirst());
            discoveredModel.set(new CachedModel(chosen, clock.instant().plus(MODEL_CACHE_TTL)));
            return chosen;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return null;
        } catch (IOException | RuntimeException ex) {
            return null;
        }
    }

    private List<Integer> buildAttemptOrder(int start, int total) {
        Instant now = clock.instant();
        List<Integer> ready = new ArrayList<>(total);
        List<Integer> cooling = new ArrayList<>(total);
        for (int i = 0; i < total; i++) {
            int slot = (start + i) % total;
            Instant until;
            synchronized (cooldownUntil) {
                until = cooldownUntil[slot];
            }
            if (!until.isAfter(now)) {
                ready.add(slot);
            } else {
                cooling.add(slot);
            }
        }
        if (!ready.isEmpty()) {
            ready.addAll(cooling);
            return ready;
        }
        cooling.sort((a, b) -> {
            synchronized (cooldownUntil) {
                return cooldownUntil[a].compareTo(cooldownUntil[b]);
            }
        });
        return cooling;
    }

    private void applyCooldown(int slot, int status) {
        if (status == 401 || status == 403) {
            markCooldown(slot, Duration.ofMinutes(10));
        } else if (status == 429 || status >= 500) {
            markCooldown(slot, Duration.ofSeconds(60));
        }
    }

    private void markCooldown(int slot, Duration duration) {
        Instant until = clock.instant().plus(duration);
        synchronized (cooldownUntil) {
            cooldownUntil[slot] = until;
        }
    }

    private static void addKey(LinkedHashSet<String> target, String candidate) {
        if (candidate != null && !candidate.isBlank()) {
            target.add(candidate.strip());
        }
    }

    private static String stripCodeFence(String raw) {
        String text = raw.strip();
        if (text.startsWith("```")) {
            int firstNewline = text.indexOf('\n');
            if (firstNewline > 0) {
                text = text.substring(firstNewline + 1);
            }
            if (text.endsWith("```")) {
                text = text.substring(0, text.length() - 3);
            }
        }
        return text.strip();
    }
}
