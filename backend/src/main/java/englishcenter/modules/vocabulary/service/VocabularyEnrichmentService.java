package englishcenter.modules.vocabulary.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import englishcenter.infrastructure.ai.CerebrasClient;
import englishcenter.modules.vocabulary.dto.VocabularyDtos.LookupTermItem;
import englishcenter.modules.vocabulary.dto.VocabularyDtos.VocabWordInput;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Uses Cerebras Inference (with automatic multi-key rotation) to enrich missing
 * American English IPA / part-of-speech metadata and structure raw OCR/pasted vocabulary text.
 * Always degrades gracefully without blocking core Vocabulary Garden operations.
 */
@Service
public class VocabularyEnrichmentService {
    private static final int MAX_CACHE_ENTRIES = 5000;
    private static final int LOOKUP_CHUNK_SIZE = 35;

    private static final String LOOKUP_SYSTEM_PROMPT = """
            You are an English lexicography assistant for Vietnamese TOEIC learners.
            Given a JSON array of English words or short phrases, return ONLY a valid JSON object:
            {"items":[{"en":"exact input term","ipa":"/US IPA/","pos":"short POS"}]}
            Rules:
            - Use General American IPA enclosed in slashes, e.g. "/ˈpɝːtʃəs/" or "/hænd aʊt/".
            - Use short lowercase POS labels: "n", "v", "adj", "adv", "prep", "conj", "pron", "phr v", "idiom", or "n/v".
            - Keep "en" identical to the input term.
            - If unsure about a term, set ipa or pos to "".
            - Output ONLY raw JSON, no markdown, no extra commentary.
            """;

    private static final String PARSE_SYSTEM_PROMPT = """
            You extract English-Vietnamese vocabulary pairs from messy OCR or pasted notes for Vietnamese learners.
            Return ONLY a valid JSON object:
            {"entries":[{"en":"English word/phrase","vi":"Vietnamese meaning","pos":"short POS","ipa":"/US IPA/","synonyms":"comma-separated English synonyms","clue":""}]}
            Rules:
            - Extract only real English-to-Vietnamese vocabulary pairs; ignore headers, page numbers, or junk noise.
            - Fix obvious OCR typos in spacing or separators.
            - Use short POS ("n", "v", "adj", "adv", "phr v", "prep", etc.) and General American IPA in slashes when known, otherwise "".
            - Keep synonyms comma-separated English words if present in source, otherwise "".
            - Maximum 100 entries. Output ONLY raw JSON, no markdown or commentary.
            """;

    private final CerebrasClient cerebras;
    private final ObjectMapper mapper;
    private final ConcurrentHashMap<String, LookupTermItem> cache = new ConcurrentHashMap<>();

    public VocabularyEnrichmentService(CerebrasClient cerebras, ObjectMapper mapper) {
        this.cerebras = cerebras;
        this.mapper = mapper;
    }

    public record WordDraft(String en, String vi, String pos, String ipa, String synonyms, String clue) {}

    public Map<String, LookupTermItem> lookupTerms(List<String> rawTerms) {
        Map<String, LookupTermItem> results = new LinkedHashMap<>();
        if (rawTerms == null || rawTerms.isEmpty()) {
            return results;
        }
        Map<String, List<String>> uncachedByKey = new LinkedHashMap<>();
        for (String raw : rawTerms) {
            if (raw == null || raw.isBlank()) {
                continue;
            }
            String trimmed = raw.strip();
            String key = normalizeKey(trimmed);
            LookupTermItem hit = cache.get(key);
            if (hit != null) {
                results.put(trimmed, new LookupTermItem(trimmed, hit.ipa(), hit.pos()));
            } else {
                uncachedByKey.computeIfAbsent(key, ignored -> new ArrayList<>()).add(trimmed);
            }
        }
        if (uncachedByKey.isEmpty() || !cerebras.isConfigured()) {
            return results;
        }

        List<String> representativeTerms = uncachedByKey.values().stream()
                .map(List::getFirst)
                .toList();

        for (int start = 0; start < representativeTerms.size(); start += LOOKUP_CHUNK_SIZE) {
            List<String> chunk = representativeTerms.subList(
                    start, Math.min(start + LOOKUP_CHUNK_SIZE, representativeTerms.size()));
            Map<String, LookupTermItem> fetched = fetchChunk(chunk);
            for (var entry : fetched.entrySet()) {
                String key = entry.getKey();
                LookupTermItem meta = entry.getValue();
                if (!meta.ipa().isBlank() || !meta.pos().isBlank()) {
                    putCache(key, meta);
                }
                List<String> originals = uncachedByKey.get(key);
                if (originals != null) {
                    for (String original : originals) {
                        results.put(original, new LookupTermItem(original, meta.ipa(), meta.pos()));
                    }
                }
            }
        }
        return results;
    }

    public List<WordDraft> enrichMissing(List<WordDraft> drafts, int maxIpaLen, int maxPosLen) {
        if (drafts.isEmpty() || !cerebras.isConfigured()) {
            return drafts;
        }
        var termsToLookup = new LinkedHashSet<String>();
        for (WordDraft draft : drafts) {
            if (draft.ipa().isBlank() || draft.pos().isBlank()) {
                termsToLookup.add(draft.en());
            }
        }
        if (termsToLookup.isEmpty()) {
            return drafts;
        }
        Map<String, LookupTermItem> lookedUp = lookupTerms(new ArrayList<>(termsToLookup));
        if (lookedUp.isEmpty()) {
            return drafts;
        }
        List<WordDraft> enriched = new ArrayList<>(drafts.size());
        for (WordDraft draft : drafts) {
            LookupTermItem meta = lookedUp.get(draft.en());
            if (meta == null) {
                meta = cache.get(normalizeKey(draft.en()));
            }
            String ipa = !draft.ipa().isBlank()
                    ? draft.ipa()
                    : clamp(meta == null ? "" : meta.ipa(), maxIpaLen);
            String pos = !draft.pos().isBlank()
                    ? draft.pos()
                    : clamp(meta == null ? "" : meta.pos(), maxPosLen);
            enriched.add(new WordDraft(draft.en(), draft.vi(), pos, ipa, draft.synonyms(), draft.clue()));
        }
        return enriched;
    }

    public List<VocabWordInput> parseRawVocabularyText(String rawText, int maxEnLen, int maxViLen, int maxIpaLen) {
        if (rawText == null || rawText.isBlank() || !cerebras.isConfigured()) {
            return List.of();
        }
        String clipped = rawText.strip();
        if (clipped.length() > 12000) {
            clipped = clipped.substring(0, 12000);
        }
        var response = cerebras.completeJson(PARSE_SYSTEM_PROMPT, clipped, 2400);
        if (response.isEmpty()) {
            return List.of();
        }
        JsonNode root = parseJsonObject(response.get());
        if (root == null) {
            return List.of();
        }
        JsonNode array = root.path("entries");
        if (!array.isArray()) {
            array = root.isArray() ? root : null;
        }
        if (array == null || array.isEmpty()) {
            return List.of();
        }
        List<VocabWordInput> parsed = new ArrayList<>();
        var seen = new LinkedHashSet<String>();
        for (JsonNode item : array) {
            if (parsed.size() >= 100) {
                break;
            }
            String en = clamp(clean(item.path("en").asString("")), maxEnLen);
            String vi = clamp(clean(item.path("vi").asString("")), maxViLen);
            if (en.isEmpty() || vi.isEmpty()) {
                continue;
            }
            String dedupKey = normalizeKey(en) + "\u0000" + normalizeKey(vi);
            if (!seen.add(dedupKey)) {
                continue;
            }
            String pos = clamp(clean(item.path("pos").asString("")), 30);
            String ipa = clamp(normalizeIpa(item.path("ipa").asString("")), maxIpaLen);
            String synonyms = clamp(clean(item.path("synonyms").asString("")), 1500);
            String clue = clamp(clean(item.path("clue").asString("")), 180);
            parsed.add(new VocabWordInput(en, vi, pos, ipa, synonyms, clue));
        }
        return parsed;
    }

    private Map<String, LookupTermItem> fetchChunk(List<String> chunk) {
        Map<String, LookupTermItem> found = new LinkedHashMap<>();
        try {
            String userPrompt = mapper.writeValueAsString(chunk);
            var response = cerebras.completeJson(LOOKUP_SYSTEM_PROMPT, userPrompt, 1600);
            if (response.isEmpty()) {
                return found;
            }
            JsonNode root = parseJsonObject(response.get());
            if (root == null) {
                return found;
            }
            JsonNode items = root.path("items");
            if (!items.isArray()) {
                items = root.isArray() ? root : null;
            }
            if (items == null) {
                return found;
            }
            for (JsonNode item : items) {
                String en = clean(item.path("en").asString(""));
                if (en.isEmpty()) {
                    continue;
                }
                String ipa = clamp(normalizeIpa(item.path("ipa").asString("")), 120);
                String pos = clamp(clean(item.path("pos").asString("")), 30);
                found.put(normalizeKey(en), new LookupTermItem(en, ipa, pos));
            }
        } catch (RuntimeException ignored) {
            return found;
        }
        return found;
    }

    private JsonNode parseJsonObject(String raw) {
        String text = raw.strip();
        try {
            return mapper.readTree(text);
        } catch (RuntimeException ex) {
            int startObj = text.indexOf('{');
            int endObj = text.lastIndexOf('}');
            if (startObj >= 0 && endObj > startObj) {
                try {
                    return mapper.readTree(text.substring(startObj, endObj + 1));
                } catch (RuntimeException ignored) {
                    return null;
                }
            }
            return null;
        }
    }

    private void putCache(String key, LookupTermItem item) {
        if (cache.size() >= MAX_CACHE_ENTRIES) {
            cache.clear();
        }
        cache.put(key, item);
    }

    private static String normalizeKey(String value) {
        return value.strip().toLowerCase(Locale.ROOT).replace('\u2019', '\'');
    }

    private static String clean(String value) {
        return value == null ? "" : value.strip().replaceAll("\\s+", " ");
    }

    private static String normalizeIpa(String raw) {
        String text = clean(raw);
        if (text.isEmpty()) {
            return "";
        }
        if (!text.startsWith("/") && !text.startsWith("[")) {
            text = "/" + text;
        }
        if (text.startsWith("/") && !text.endsWith("/")) {
            text = text + "/";
        }
        return text;
    }

    private static String clamp(String value, int maxLen) {
        if (value == null || value.isEmpty() || maxLen <= 0) {
            return "";
        }
        return value.length() <= maxLen ? value : value.substring(0, maxLen).strip();
    }
}
