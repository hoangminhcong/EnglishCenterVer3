package englishcenter.modules.vocabulary.dto;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class VocabularyDtos {
    private VocabularyDtos() {}

    public record CreateCourseRequest(
            @NotBlank(message = "Nhập tên từ 1 đến 120 ký tự.")
            @Size(max = 120, message = "Nhập tên từ 1 đến 120 ký tự.")
            String title,
            @Size(max = 32)
            String image) {}

    public record RenameRequest(
            @NotBlank(message = "Nhập tên từ 1 đến 120 ký tự.")
            @Size(max = 120, message = "Nhập tên từ 1 đến 120 ký tự.")
            String title) {}

    public record VocabWordInput(
            @NotBlank(message = "Mỗi từ cần có tiếng Anh và nghĩa tiếng Việt.")
            @Size(max = 180, message = "Từ tiếng Anh tối đa 180 ký tự.")
            String en,
            @NotBlank(message = "Mỗi từ cần có tiếng Anh và nghĩa tiếng Việt.")
            @Size(max = 400, message = "Nghĩa tiếng Việt tối đa 400 ký tự.")
            String vi,
            @Size(max = 40, message = "Từ loại tối đa 40 ký tự.")
            String pos,
            @Size(max = 180, message = "Phiên âm IPA tối đa 180 ký tự.")
            String ipa,
            @Size(max = 1500, message = "Từ đồng nghĩa tối đa 1500 ký tự.")
            String synonyms,
            @Size(max = 180, message = "Gợi ý tối đa 180 ký tự.")
            String clue) {}

    public record CreatePotRequest(
            @NotBlank(message = "Nhập tên từ 1 đến 120 ký tự.")
            @Size(max = 120, message = "Nhập tên từ 1 đến 120 ký tự.")
            String title,
            @NotEmpty(message = "Chậu từ cần ít nhất 1 từ vựng.")
            @Size(max = 500, message = "Mỗi chậu chứa tối đa 500 từ.")
            List<@Valid VocabWordInput> entries) {}

    public record AppendWordsRequest(
            @NotEmpty(message = "Cần ít nhất 1 từ vựng để thêm vào chậu.")
            @Size(max = 500, message = "Mỗi lần thêm tối đa 500 từ.")
            List<@Valid VocabWordInput> entries) {}

    public record UpdateSynonymsRequest(
            @NotNull(message = "Thiếu danh sách từ đồng nghĩa.")
            @Size(max = 1500, message = "Từ đồng nghĩa tối đa 1500 ký tự.")
            String synonyms) {}

    public record StudyRoundRequest(
            @NotNull(message = "Thiếu vòng học.")
            Integer round,
            @NotEmpty(message = "Thiếu danh sách từ của nhóm học.")
            @Size(max = 5, message = "Mỗi nhóm học tối đa 5 từ.")
            List<@NotNull UUID> wordIds,
            OffsetDateTime completedAt) {}

    public record SpeedReviewRequest(
            @NotBlank(message = "Thiếu mã lượt ôn tập.")
            @Size(min = 4, max = 100, message = "Mã lượt ôn tập không hợp lệ.")
            String attemptId,
            @NotNull(message = "Thiếu điểm số.")
            @Min(value = 0, message = "Điểm số không hợp lệ.")
            Integer score,
            @NotNull(message = "Thiếu số câu đã trả lời.")
            @Min(value = 1, message = "Số câu đã trả lời phải lớn hơn 0.")
            Integer answeredCount,
            OffsetDateTime completedAt) {}

    public record ReschedulePotRequest(
            @NotNull(message = "Thiếu ngày và giờ héo.")
            OffsetDateTime nextWitherAt) {}

    public record RecordActivityRequest(OffsetDateTime completedAt) {}

    public record VocabWordDto(
            UUID id,
            UUID potId,
            String en,
            String vi,
            String pos,
            String ipa,
            String synonyms,
            String clue,
            int batch,
            int level) {}

    public record VocabPotSummaryDto(
            UUID id,
            String title,
            String plantDesign,
            int total,
            int bloomed,
            int learnedSteps,
            int best,
            int reviewWins,
            OffsetDateTime nextWitherAt) {}

    public record VocabCourseSummaryDto(
            UUID id,
            String title,
            String image,
            List<VocabPotSummaryDto> pots) {}

    public record VocabActivityDto(
            LocalDate day,
            int streak,
            int longestStreak) {}

    public record VocabularyLibraryDto(
            List<VocabCourseSummaryDto> courses,
            VocabActivityDto activity) {}

    public record AppendWordsResponse(
            int addedCount,
            List<VocabWordDto> words) {}

    public record ProgressResponse(
            VocabPotSummaryDto pot,
            VocabActivityDto activity) {}

    // Cerebras AI helper DTOs (server-side key rotation)
    public record LookupTermsRequest(
            @NotEmpty
            @Size(max = 100)
            List<@NotBlank @Size(max = 180) String> terms) {}

    public record LookupTermItem(String en, String ipa, String pos) {}

    public record LookupTermsResponse(Map<String, LookupTermItem> entries) {}

    public record ParseTextRequest(
            @NotBlank
            @Size(max = 12000)
            String rawText) {}

    public record ScanImageRequest(
            @NotBlank
            @Size(max = 3500000)
            String imageDataUrl) {}

    public record ParseTextResponse(List<VocabWordInput> entries) {}
}
