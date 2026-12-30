package englishcenter.modules.toeic.service;

import java.nio.charset.StandardCharsets;
import java.util.*;

import englishcenter.modules.toeic.dto.ToeicAuthoringDtos.*;

// [Phụ trách: Anh Đoàn] Phase 11 · Bộ chuẩn hóa cấu trúc 7 Part, đánh lại số câu hỏi và kiểm định điều kiện xuất bản đề thi TOEIC.
public final class ToeicTestValidator {
    private ToeicTestValidator() {}

    public record PartMeta(int partNumber, String partName, String section, boolean groupedMode,
            String defaultInstructions) {}

    public record NormalizedContent(List<AuthoringTestPart> parts,
            Map<String, AuthoringAnswerKey> answerKeys, int totalQuestions) {}

    public static final List<PartMeta> PARTS_META = List.of(
            new PartMeta(1, "Part 1: Photographs", "listening", false,
                    "Nghe 4 câu mô tả bức hình và chọn đáp án đúng nhất A, B, C hoặc D."),
            new PartMeta(2, "Part 2: Question-Response", "listening", false,
                    "Nghe câu hỏi/phát biểu và 3 lời hồi đáp A, B, C để chọn câu phù hợp nhất."),
            new PartMeta(3, "Part 3: Conversations", "listening", true,
                    "Nghe đoạn hội thoại ngắn và trả lời chùm câu hỏi đi kèm."),
            new PartMeta(4, "Part 4: Talks", "listening", true,
                    "Nghe bài nói ngắn từ một người nói và trả lời chùm câu hỏi đi kèm."),
            new PartMeta(5, "Part 5: Incomplete Sentences", "reading", false,
                    "Chọn từ hoặc cụm từ đúng nhất để điền vào chỗ trống trong câu."),
            new PartMeta(6, "Part 6: Text Completion", "reading", true,
                    "Đọc đoạn văn bản và chọn đáp án đúng điền vào từng chỗ trống."),
            new PartMeta(7, "Part 7: Reading Comprehension", "reading", true,
                    "Đọc đoạn văn đơn hoặc đa đoạn văn và trả lời chùm câu hỏi đọc hiểu."));

    public static List<AuthoringTestPart> defaultEmptyParts() {
        return PARTS_META.stream()
                .map(m -> new AuthoringTestPart(m.partNumber(), m.partName(), m.section(), m.groupedMode(),
                        true, m.defaultInstructions(), List.of()))
                .toList();
    }

    public static boolean isBrokenMediaUrl(String rawUrl) {
        if (rawUrl == null) return false;
        String v = rawUrl.strip();
        if (v.isEmpty()) return false;
        String lower = v.toLowerCase(Locale.ROOT);
        if (lower.startsWith("failed:") || lower.contains("upload-failed") || lower.equals("error")) {
            return true;
        }
        return !(lower.startsWith("https://") || lower.startsWith("http://")
                || lower.startsWith("data:") || lower.startsWith("blob:") || lower.startsWith("/"));
    }

    public static boolean isBlobMediaUrl(String rawUrl) {
        return rawUrl != null && rawUrl.strip().toLowerCase(Locale.ROOT).startsWith("blob:");
    }

    public static List<String> collectBrokenMediaErrors(String thumbnailUrl, String sampleCheckAudioUrl,
            List<AuthoringTestPart> parts) {
        List<String> errors = new ArrayList<>();
        if (isBrokenMediaUrl(thumbnailUrl)) {
            errors.add("Ảnh đại diện đề thi bị lỗi hoặc sai định dạng URL.");
        }
        if (isBrokenMediaUrl(sampleCheckAudioUrl)) {
            errors.add("Tệp âm thanh kiểm tra thiết bị bị lỗi hoặc sai định dạng URL.");
        }
        for (var part : safeList(parts)) {
            for (var grp : safeList(part.groups())) {
                if (isBrokenMediaUrl(grp.audioUrl())) {
                    errors.add(part.partName() + ": Tệp âm thanh nhóm bị lỗi tải lên.");
                }
                if (isBrokenMediaUrl(grp.imageUrl())) {
                    errors.add(part.partName() + ": Hình ảnh nhóm bị lỗi tải lên.");
                }
                for (var q : safeList(grp.questions())) {
                    if (isBrokenMediaUrl(q.audioUrl())) {
                        errors.add("Câu #" + q.questionNumber() + " (Part " + part.partNumber()
                                + "): Tệp âm thanh bị lỗi tải lên.");
                    }
                    if (isBrokenMediaUrl(q.imageUrl())) {
                        errors.add("Câu #" + q.questionNumber() + " (Part " + part.partNumber()
                                + "): Hình ảnh bị lỗi tải lên.");
                    }
                }
            }
        }
        return errors;
    }

    // Chuẩn hóa 7 Part, đánh số lại thứ tự câu hỏi và map lại UUID (sinh mới toàn bộ nếu freshUuids=true khi clone/publish v2+).
    public static NormalizedContent renumberAndNormalize(List<AuthoringTestPart> rawParts,
            Map<String, AuthoringAnswerKey> rawKeys, boolean freshUuids) {
        Map<Integer, AuthoringTestPart> byNumber = new HashMap<>();
        for (var part : safeList(rawParts)) {
            if (part != null && part.partNumber() >= 1 && part.partNumber() <= 7) {
                byNumber.put(part.partNumber(), part);
            }
        }
        Map<String, AuthoringAnswerKey> inputKeys = rawKeys == null ? Map.of() : rawKeys;
        Map<String, AuthoringAnswerKey> normalizedKeys = new LinkedHashMap<>();
        List<AuthoringTestPart> outParts = new ArrayList<>(7);
        int questionSeq = 0;

        for (var meta : PARTS_META) {
            var srcPart = byNumber.get(meta.partNumber());
            boolean allowStandalone = srcPart == null || srcPart.allowStandaloneSelection();
            String instructions = srcPart != null && srcPart.instructions() != null && !srcPart.instructions().isBlank()
                    ? srcPart.instructions().strip()
                    : meta.defaultInstructions();
            List<AuthoringQuestionGroup> outGroups = new ArrayList<>();
            int groupOrder = 0;
            for (var srcGrp : safeList(srcPart == null ? null : srcPart.groups())) {
                if (srcGrp == null) continue;
                groupOrder++;
                String newGroupId = resolveUuid(srcGrp.id(), "grp-" + meta.partNumber() + "-" + groupOrder, freshUuids);
                List<AuthoringQuestion> outQuestions = new ArrayList<>();
                for (var srcQ : safeList(srcGrp.questions())) {
                    if (srcQ == null) continue;
                    questionSeq++;
                    String oldQId = nonNull(srcQ.id());
                    String newQId = resolveUuid(oldQId, "q-" + questionSeq, freshUuids);
                    Map<String, String> optIdMap = new HashMap<>();
                    List<AuthoringOption> outOptions = new ArrayList<>();
                    Set<String> seenLabels = new HashSet<>();
                    for (var srcOpt : safeList(srcQ.options())) {
                        if (srcOpt == null) continue;
                        String label = nonNull(srcOpt.label()).strip().toUpperCase(Locale.ROOT);
                        if (!List.of("A", "B", "C", "D").contains(label) || !seenLabels.add(label)) continue;
                        String oldOptId = nonNull(srcOpt.id());
                        String newOptId = resolveUuid(oldOptId, "opt-" + newQId + "-" + label, freshUuids);
                        if (!oldOptId.isEmpty()) optIdMap.put(oldOptId, newOptId);
                        outOptions.add(new AuthoringOption(newOptId, label, nonNull(srcOpt.text()),
                                nonNull(srcOpt.imageUrl()).strip()));
                    }
                    outQuestions.add(new AuthoringQuestion(
                            newQId, questionSeq, meta.partNumber(), newGroupId,
                            nonNull(srcQ.questionText()), nonNull(srcQ.audioUrl()).strip(),
                            srcQ.audioDurationSeconds(), nonNull(srcQ.imageUrl()).strip(),
                            nonNull(srcQ.imageAlt()).strip(), List.copyOf(outOptions), questionSeq));

                    var oldKey = inputKeys.get(oldQId);
                    if (oldKey != null) {
                        String oldCorrect = nonNull(oldKey.correctOptionId());
                        String mappedCorrect = optIdMap.getOrDefault(oldCorrect, "");
                        if (mappedCorrect.isEmpty() && !oldCorrect.isEmpty() && !freshUuids) {
                            String candidate = resolveUuid(oldCorrect, "opt-key-" + newQId, false);
                            boolean exists = outOptions.stream().anyMatch(o -> o.id().equals(candidate));
                            if (exists) mappedCorrect = candidate;
                        }
                        normalizedKeys.put(newQId, new AuthoringAnswerKey(
                                newQId, mappedCorrect, nonNull(oldKey.explanation()),
                                nonNull(oldKey.transcript()), nonNull(oldKey.translation())));
                    }
                }
                List<String> cleanPassages = safeList(srcGrp.passages()).stream()
                        .filter(Objects::nonNull).toList();
                outGroups.add(new AuthoringQuestionGroup(
                        newGroupId, meta.partNumber(), nonNull(srcGrp.groupTitle()),
                        blankToNull(srcGrp.audioGroupId()), nonNull(srcGrp.passageText()),
                        cleanPassages, nonNull(srcGrp.audioUrl()).strip(), srcGrp.audioDurationSeconds(),
                        nonNull(srcGrp.imageUrl()).strip(), nonNull(srcGrp.imageAlt()).strip(),
                        groupOrder, List.copyOf(outQuestions)));
            }
            outParts.add(new AuthoringTestPart(
                    meta.partNumber(), meta.partName(), meta.section(), meta.groupedMode(),
                    allowStandalone, instructions, List.copyOf(outGroups)));
        }
        return new NormalizedContent(List.copyOf(outParts), Map.copyOf(normalizedKeys), questionSeq);
    }

    // Kiểm định toàn bộ điều kiện bắt buộc trước khi xuất bản đề thi TOEIC (media, đoạn văn Part 6–7, ảnh Part 1, audio Listening, đáp án đúng).
    public static List<String> validateForPublish(String thumbnailUrl, List<AuthoringTestPart> parts,
            Map<String, AuthoringAnswerKey> answerKeys) {
        List<String> errors = new ArrayList<>();
        Map<String, AuthoringAnswerKey> keys = answerKeys == null ? Map.of() : answerKeys;

        if (isBrokenMediaUrl(thumbnailUrl)) {
            errors.add("Ảnh đại diện đề thi bị lỗi tải lên hoặc URL không hợp lệ.");
        }
        if (isBlobMediaUrl(thumbnailUrl)) {
            errors.add("Ảnh đại diện đề thi đang dùng đường dẫn tạm thời, không thể xuất bản.");
        }

        int totalQuestions = 0;
        Set<String> seenGroups = new HashSet<>();
        Set<String> seenQuestions = new HashSet<>();
        Set<String> seenOptions = new HashSet<>();

        for (var part : safeList(parts)) {
            for (var grp : safeList(part.groups())) {
                if (!seenGroups.add(grp.id())) {
                    errors.add(part.partName() + ": Trùng mã định danh nhóm câu hỏi.");
                }
                if (isBrokenMediaUrl(grp.audioUrl()) || isBrokenMediaUrl(grp.imageUrl())) {
                    errors.add(part.partName() + ": Tệp media của nhóm bị lỗi tải lên hoặc sai định dạng.");
                }
                if (isBlobMediaUrl(grp.audioUrl()) || isBlobMediaUrl(grp.imageUrl())) {
                    errors.add(part.partName() + ": Tệp media của nhóm đang dùng URL tạm thời.");
                }
                if (safeList(grp.questions()).isEmpty()) {
                    errors.add(part.partName() + ": Nhóm câu hỏi \"" + nonNull(grp.groupTitle()) + "\" đang rỗng.");
                }
                boolean hasPassage = !nonNull(grp.passageText()).isBlank()
                        || !nonNull(grp.imageUrl()).isBlank()
                        || safeList(grp.passages()).stream().anyMatch(p -> p != null && !p.isBlank());
                if ((part.partNumber() == 6 || part.partNumber() == 7) && !hasPassage) {
                    errors.add(part.partName() + ": Nhóm câu hỏi thiếu nội dung đoạn văn hoặc ảnh văn bản.");
                }

                for (var q : safeList(grp.questions())) {
                    totalQuestions++;
                    String qTag = "Câu #" + q.questionNumber() + " (Part " + part.partNumber() + ")";
                    int expectedOpts = part.partNumber() == 2 ? 3 : 4;
                    if (!seenQuestions.add(q.id())) {
                        errors.add(qTag + ": Trùng mã định danh câu hỏi.");
                    }
                    var options = safeList(q.options());
                    for (var opt : options) {
                        if (!seenOptions.add(opt.id())) {
                            errors.add(qTag + ": Trùng mã định danh phương án.");
                        }
                    }
                    if (isBrokenMediaUrl(q.audioUrl()) || isBrokenMediaUrl(q.imageUrl())) {
                        errors.add(qTag + ": Tệp âm thanh hoặc hình ảnh bị lỗi tải lên.");
                    }
                    if (isBlobMediaUrl(q.audioUrl()) || isBlobMediaUrl(q.imageUrl())) {
                        errors.add(qTag + ": Tệp âm thanh hoặc hình ảnh đang dùng URL tạm thời.");
                    }
                    if (options.size() != expectedOpts) {
                        errors.add(qTag + ": Yêu cầu đúng " + expectedOpts + " lựa chọn đáp án.");
                    }
                    if (part.partNumber() >= 3 && options.stream().anyMatch(o -> nonNull(o.text()).isBlank())) {
                        errors.add(qTag + ": Các lựa chọn đáp án ở Part " + part.partNumber() + " không được để trống.");
                    }
                    if (part.partNumber() >= 3 && nonNull(q.questionText()).isBlank()) {
                        errors.add(qTag + ": Thiếu nội dung câu hỏi.");
                    }
                    if ("listening".equals(part.section())
                            && nonNull(q.audioUrl()).isBlank() && nonNull(grp.audioUrl()).isBlank()) {
                        errors.add(qTag + ": Câu hỏi Listening bắt buộc có tệp âm thanh.");
                    }
                    if (part.partNumber() == 1 && nonNull(q.imageUrl()).isBlank()) {
                        errors.add(qTag + ": Câu mô tả tranh Part 1 bắt buộc đính kèm hình ảnh.");
                    }
                    var key = keys.get(q.id());
                    boolean validKey = key != null && options.stream()
                            .anyMatch(o -> o.id().equals(key.correctOptionId()));
                    if (!validKey) {
                        errors.add(qTag + ": Chưa thiết lập đáp án đúng hợp lệ.");
                    }
                }
            }
        }
        if (totalQuestions == 0) {
            errors.add("Đề thi chưa có bất kỳ câu hỏi nào.");
        }
        return errors;
    }

    private static String resolveUuid(String raw, String fallbackSeed, boolean fresh) {
        if (fresh) return UUID.randomUUID().toString();
        if (raw != null && !raw.isBlank()) {
            try {
                return UUID.fromString(raw.strip()).toString();
            } catch (IllegalArgumentException ignored) {
                return UUID.nameUUIDFromBytes(raw.strip().getBytes(StandardCharsets.UTF_8)).toString();
            }
        }
        return UUID.nameUUIDFromBytes((fallbackSeed + "-" + UUID.randomUUID()).getBytes(StandardCharsets.UTF_8))
                .toString();
    }

    private static <T> List<T> safeList(List<T> list) {
        return list == null ? List.of() : list;
    }

    private static String nonNull(String value) {
        return value == null ? "" : value;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
