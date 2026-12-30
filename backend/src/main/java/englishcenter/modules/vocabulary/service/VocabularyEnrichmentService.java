package englishcenter.modules.vocabulary.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import englishcenter.infrastructure.ai.CerebrasClient;
import englishcenter.modules.vocabulary.dto.VocabularyDtos.LookupTermItem;
import englishcenter.modules.vocabulary.dto.VocabularyDtos.VocabWordInput;
import org.springframework.stereotype.Service;

/**
 * Uses Cerebras Inference (qwen-3.8-27b with 3-key rotation and disable_reasoning)
 * to:
 * 1. Directly read vocabulary notebook/book photos via Vision (compact pipe format)
 * 2. Parse messy OCR / pasted notes into structured entries
 * 3. Look up General American IPA & POS with an in-memory cache (0 tokens on hits)
 *
 * Uses pipe-separated rows (en|pos|synonyms|vi|ipa) instead of verbose JSON
 * to cut output tokens by ~65% and speed up inference significantly.
 */
// [Phụ trách: Anh Đoàn] Phase 13 · Tích hợp Cerebras AI để tra cứu IPA/POS (có cache RAM), tách văn bản từ vựng và quét ảnh trang vở.
@Service
public class VocabularyEnrichmentService {
    private static final int MAX_CACHE_ENTRIES = 5000;
    private static final int LOOKUP_CHUNK_SIZE = 45;

    private static final Pattern TRAILING_POS_RE = Pattern.compile(
            "\\s*\\(\\s*(n|v|adj|adv|prep|conj|pron|phr\\s*v|phrasal\\s*verb|idiom|n/v|v/n|adj/adv|noun|verb|adjective|adverb)\\s*\\.?\\s*\\)\\s*$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern LEADING_NUMBER_RE = Pattern.compile("^\\s*(?:[•●▪\\-*]+|\\d{1,3}[.):\\-]?)\\s+");

    private static final String LOOKUP_SYSTEM_PROMPT = """
            Output ONLY pipe-separated lines (no header, no markdown, no notes):
            en|ipa|pos
            Rules:
            - Keep en identical to input.
            - ipa: General American IPA in slashes, e.g. /ˈpɝːtʃəs/.
            - pos: short lowercase (n, v, adj, adv, phr v, prep, conj, pron, idiom).
            - Leave blank if unsure.
            """;

    private static final String PARSE_TEXT_SYSTEM_PROMPT = """
            Extract English-Vietnamese vocabulary pairs from Vietnamese student notes/OCR.
            Output ONLY pipe-separated lines (no header, no markdown, no commentary):
            en|pos|synonyms|vi|ipa
            Rules:
            - Patterns: 'English (pos) Vietnamese' OR 'A = B = C (pos) Vietnamese' OR 'A : Vietnamese'.
            - When synonyms exist (A = B = C), put ONLY A in en, and B, C (comma-separated) in synonyms.
            - pos: short lowercase (n, v, adj, adv, phr v, prep, conj, pron, idiom). Infer if missing.
            - Fix obvious OCR spelling errors in English and Vietnamese (e.g. 'k bt' -> 'không biết', 'qly' -> 'quản lý').
            - ipa: General American IPA of en in slashes /.../.
            - Ignore page numbers, titles, or non-vocabulary lines. Max 80 lines.
            """;

    private static final String VISION_SYSTEM_PROMPT = """
            Read every English-Vietnamese vocabulary entry in this notebook/page image.
            Output ONLY pipe-separated lines (no header, no markdown, no commentary):
            en|pos|synonyms|vi|ipa
            Rules:
            - Common line patterns: '1. word (n) nghĩa tiếng Việt', 'word : nghĩa', or 'A = B = C (v) nghĩa'.
            - For 'A = B = C (pos) nghĩa', put A in en and 'B, C' in synonyms (leave synonyms empty if none).
            - pos: short lowercase (n, v, adj, adv, phr v, prep, conj, pron, idiom). Infer if unclear.
            - Expand common Vietnamese shorthand cleanly (e.g. 'qly' -> 'quản lý', 'k bt' -> 'không biết', 'đc' -> 'được').
            - ipa: General American IPA of en in slashes /.../.
            - Read carefully from top to bottom. Never invent words that are not visible in the image.
            """;

    private final CerebrasClient cerebras;
    private final ConcurrentHashMap<String, LookupTermItem> cache = new ConcurrentHashMap<>();

    public VocabularyEnrichmentService(CerebrasClient cerebras) {
        this.cerebras = cerebras;
    }

    public record WordDraft(String en, String vi, String pos, String ipa, String synonyms, String clue) {}

    // Tra cứu IPA và POS theo từng batch (ưu tiên lấy từ cache trong RAM trước khi gọi Cerebras).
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
            Map<String, LookupTermItem> fetched = fetchLookupChunk(chunk);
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

    // Tự động điền IPA và POS còn trống cho danh sách từ mới trước khi lưu vào DB.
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

    // Tách danh sách từ vựng từ văn bản dán tự do/OCR qua Cerebras theo định dạng gọn phân tách bằng dấu '|'.
    public List<VocabWordInput> parseRawVocabularyText(String rawText, int maxEnLen, int maxViLen, int maxIpaLen) {
        if (rawText == null || rawText.isBlank() || !cerebras.isConfigured()) {
            return List.of();
        }
        String compacted = compactRawLines(rawText);
        if (compacted.isBlank()) {
            return List.of();
        }
        var response = cerebras.completeText(PARSE_TEXT_SYSTEM_PROMPT, compacted, 2200);
        if (response.isEmpty()) {
            return List.of();
        }
        return finalizeParsedEntries(parsePipeEntries(response.get(), maxEnLen, maxViLen, maxIpaLen), maxIpaLen);
    }

    // Đọc ảnh chụp sổ từ vựng bằng Vision AI và chuẩn hóa thành danh sách từ (kèm cache IPA/POS).
    public List<VocabWordInput> scanVocabularyImage(String imageDataUrl, int maxEnLen, int maxViLen, int maxIpaLen) {
        if (imageDataUrl == null || !imageDataUrl.startsWith("data:image/") || !cerebras.isConfigured()) {
            return List.of();
        }
        var response = cerebras.completeVision(
                VISION_SYSTEM_PROMPT,
                "Transcribe all vocabulary entries in this image as en|pos|synonyms|vi|ipa.",
                imageDataUrl,
                2400);
        if (response.isEmpty()) {
            return List.of();
        }
        return finalizeParsedEntries(parsePipeEntries(response.get(), maxEnLen, maxViLen, maxIpaLen), maxIpaLen);
    }

    private List<VocabWordInput> finalizeParsedEntries(List<VocabWordInput> rawEntries, int maxIpaLen) {
        if (rawEntries.isEmpty()) {
            return rawEntries;
        }
        // Cache every IPA/POS already produced by Vision/Parse so subsequent /lookup calls spend 0 tokens.
        List<String> missingMetaTerms = new ArrayList<>();
        for (VocabWordInput item : rawEntries) {
            if (!item.ipa().isBlank() || !item.pos().isBlank()) {
                putCache(normalizeKey(item.en()), new LookupTermItem(item.en(), item.ipa(), item.pos()));
            }
            if (item.ipa().isBlank()) {
                missingMetaTerms.add(item.en());
            }
        }
        if (missingMetaTerms.isEmpty()) {
            return rawEntries;
        }
        Map<String, LookupTermItem> filled = lookupTerms(missingMetaTerms);
        if (filled.isEmpty()) {
            return rawEntries;
        }
        List<VocabWordInput> out = new ArrayList<>(rawEntries.size());
        for (VocabWordInput item : rawEntries) {
            if (!item.ipa().isBlank() && !item.pos().isBlank()) {
                out.add(item);
                continue;
            }
            LookupTermItem meta = filled.get(item.en());
            if (meta == null) {
                meta = cache.get(normalizeKey(item.en()));
            }
            String ipa = !item.ipa().isBlank() ? item.ipa() : clamp(meta == null ? "" : meta.ipa(), maxIpaLen);
            String pos = !item.pos().isBlank() ? item.pos() : clamp(meta == null ? "" : meta.pos(), 30);
            out.add(new VocabWordInput(item.en(), item.vi(), pos, ipa, item.synonyms(), item.clue()));
        }
        return out;
    }

    private Map<String, LookupTermItem> fetchLookupChunk(List<String> chunk) {
        Map<String, LookupTermItem> found = new LinkedHashMap<>();
        String userPrompt = String.join("\n", chunk);
        var response = cerebras.completeText(LOOKUP_SYSTEM_PROMPT, userPrompt, Math.min(1800, 120 + chunk.size() * 28));
        if (response.isEmpty()) {
            return found;
        }
        for (String line : response.get().split("\\r?\\n")) {
            String trimmed = line.strip();
            if (trimmed.isEmpty() || trimmed.toLowerCase(Locale.ROOT).startsWith("en|")) {
                continue;
            }
            String[] cols = trimmed.split("\\|", -1);
            if (cols.length < 2) {
                cols = trimmed.split("\\t", -1);
            }
            if (cols.length < 2) {
                continue;
            }
            String en = clean(cols[0]);
            if (en.isEmpty()) {
                continue;
            }
            String ipa = clamp(normalizeIpa(cols.length > 1 ? cols[1] : ""), 120);
            String pos = clamp(normalizePos(cols.length > 2 ? cols[2] : ""), 30);
            found.put(normalizeKey(en), new LookupTermItem(en, ipa, pos));
        }
        return found;
    }

    private List<VocabWordInput> parsePipeEntries(String rawOutput, int maxEnLen, int maxViLen, int maxIpaLen) {
        List<VocabWordInput> parsed = new ArrayList<>();
        var seen = new LinkedHashSet<String>();
        for (String line : rawOutput.split("\\r?\\n")) {
            if (parsed.size() >= 100) {
                break;
            }
            String trimmed = line.strip();
            if (trimmed.isEmpty() || trimmed.startsWith("```")) {
                continue;
            }
            // Strip markdown table border pipes if model wraps row in | ... |
            if (trimmed.startsWith("|") && trimmed.endsWith("|") && trimmed.length() > 2) {
                trimmed = trimmed.substring(1, trimmed.length() - 1).strip();
            }
            if (trimmed.matches("^[-:|\\s]+$")) {
                continue;
            }
            String[] cols = trimmed.split("\\|", -1);
            if (cols.length < 2) {
                cols = trimmed.split("\\t", -1);
            }
            if (cols.length < 2) {
                continue;
            }
            String rawEn = LEADING_NUMBER_RE.matcher(clean(cols[0])).replaceFirst("").strip();
            if (rawEn.equalsIgnoreCase("en") || rawEn.equalsIgnoreCase("english")) {
                continue;
            }

            String rawPos = cols.length >= 4 ? clean(cols[1]) : "";
            String rawSyn = cols.length >= 4 ? clean(cols[2]) : "";
            String rawVi = cols.length >= 4 ? clean(cols[3]) : clean(cols[1]);
            String rawIpa = cols.length >= 5 ? clean(cols[4]) : "";

            // Post-process: extract embedded "(n)/(v)/(adj)..." from en if model left it attached
            Matcher posMatcher = TRAILING_POS_RE.matcher(rawEn);
            if (posMatcher.find()) {
                if (rawPos.isBlank()) {
                    rawPos = posMatcher.group(1);
                }
                rawEn = rawEn.substring(0, posMatcher.start()).strip();
            }

            // Post-process: enforce A = B = C -> en = A, synonyms = B, C (+ any existing synonyms)
            String[] eqParts = rawEn.split("[=＝]");
            String mainEn = clean(eqParts[0]);
            var synSet = new LinkedHashSet<String>();
            String mainKey = normalizeKey(mainEn);
            for (int i = 1; i < eqParts.length; i++) {
                String term = clean(eqParts[i]);
                if (!term.isEmpty() && !normalizeKey(term).equals(mainKey)) {
                    synSet.add(term);
                }
            }
            if (!rawSyn.isEmpty()) {
                for (String term : rawSyn.split("[,，;=＝/]")) {
                    String cleaned = clean(term);
                    if (!cleaned.isEmpty() && !cleaned.equals("-") && !normalizeKey(cleaned).equals(mainKey)) {
                        synSet.add(cleaned);
                    }
                }
            }

            String en = clamp(mainEn, maxEnLen);
            String vi = clamp(rawVi, maxViLen);
            if (en.isEmpty() || vi.isEmpty()) {
                continue;
            }
            String dedupKey = normalizeKey(en) + "\u0000" + normalizeKey(vi);
            if (!seen.add(dedupKey)) {
                continue;
            }
            String pos = clamp(normalizePos(rawPos), 30);
            String ipa = clamp(normalizeIpa(rawIpa), maxIpaLen);
            String synonyms = clamp(String.join(", ", synSet), 1500);
            parsed.add(new VocabWordInput(en, vi, pos, ipa, synonyms, ""));
        }
        return parsed;
    }

    private static String compactRawLines(String rawText) {
        StringBuilder sb = new StringBuilder();
        for (String line : rawText.split("\\r?\\n")) {
            String cleaned = line.replaceAll("[\\t\\u00A0]+", " ")
                    .replaceAll("[|_~`]{2,}", " ")
                    .replaceAll("\\s{2,}", " ")
                    .strip();
            cleaned = LEADING_NUMBER_RE.matcher(cleaned).replaceFirst("").strip();
            if (cleaned.length() < 3) {
                continue;
            }
            if (!sb.isEmpty()) {
                sb.append('\n');
            }
            sb.append(cleaned);
            if (sb.length() >= 8000) {
                break;
            }
        }
        return sb.toString();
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

    private static String normalizePos(String raw) {
        String text = clean(raw).toLowerCase(Locale.ROOT).replaceAll("[().]", "").strip();
        return switch (text) {
            case "", "-", "none", "n/a" -> "";
            case "noun" -> "n";
            case "verb" -> "v";
            case "adjective" -> "adj";
            case "adverb" -> "adv";
            case "preposition" -> "prep";
            case "conjunction" -> "conj";
            case "pronoun" -> "pron";
            case "phrasal verb", "phrv", "phr v" -> "phr v";
            default -> text;
        };
    }

    private static String normalizeIpa(String raw) {
        String text = clean(raw);
        if (text.isEmpty() || text.equals("-") || text.equalsIgnoreCase("n/a")) {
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
