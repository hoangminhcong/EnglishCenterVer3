package englishcenter.modules.toeic.dto;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

public final class ToeicAuthoringDtos {
    private ToeicAuthoringDtos() {}

    public enum TestStatus { draft, published, hidden, archived }

    public record ConversionRowInput(
            @NotNull @Min(0) @Max(100) Integer rawCorrectCount,
            @Size(max = 40) String correctCountLabel,
            @NotNull @Min(5) @Max(495) Integer listeningScaledScore,
            @NotNull @Min(5) @Max(495) Integer readingScaledScore) {}

    public record ConversionRow(int rawCorrectCount, String correctCountLabel,
            int listeningScaledScore, int readingScaledScore) {}

    public record ConversionTable(UUID id, String versionCode, String title, LocalDate effectiveFrom,
            String status, List<ConversionRow> rows) {}

    public record UpsertConversionRequest(
            @NotBlank @Size(max = 220) String title,
            @NotNull LocalDate effectiveFrom,
            @NotEmpty @Size(min = 1, max = 101) List<@Valid ConversionRowInput> rows) {}

    public record AuthoringOption(String id, String label, String text, String imageUrl) {}

    public record AuthoringQuestion(String id, int questionNumber, int partNumber, String groupId,
            String questionText, String audioUrl, Integer audioDurationSeconds, String imageUrl,
            String imageAlt, List<AuthoringOption> options, int displayOrder) {}

    public record AuthoringQuestionGroup(String id, int partNumber, String groupTitle, String audioGroupId,
            String passageText, List<String> passages, String audioUrl, Integer audioDurationSeconds,
            String imageUrl, String imageAlt, int displayOrder, List<AuthoringQuestion> questions) {}

    public record AuthoringTestPart(int partNumber, String partName, String section, boolean groupedMode,
            boolean allowStandaloneSelection, String instructions, List<AuthoringQuestionGroup> groups) {}

    public record AuthoringAnswerKey(String questionId, String correctOptionId, String explanation,
            String transcript, String translation) {}

    public record TestVersionSummary(UUID versionId, int versionNumber, String versionCode,
            UUID conversionTableId, String conversionTableCode, int totalQuestions, boolean isPublished,
            String publishedBy, OffsetDateTime publishedAt, String changeNote) {}

    public record TestWorkingDraft(int versionNumber, List<AuthoringTestPart> parts,
            Map<String, AuthoringAnswerKey> answerKeys, OffsetDateTime updatedAt) {}

    public record TestSummary(UUID id, String code, String slug, String title, String collectionGroup,
            String skillCategory, String difficulty, UUID conversionTableId, String conversionTableCode,
            String status, int activeVersionNumber, int attemptsCount, int totalQuestions,
            int validationErrorCount, boolean hasWorkingDraft, OffsetDateTime updatedAt) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record TestDetail(UUID id, String code, String slug, String title, String collectionGroup,
            String skillCategory, String difficulty, UUID conversionTableId, String conversionTableCode,
            String status, int activeVersionNumber, int attemptsCount, int totalQuestions,
            int validationErrorCount, boolean hasWorkingDraft, OffsetDateTime updatedAt,
            int durationMinutes, int standardTotalQuestions, boolean allowPartSelection,
            List<Integer> availableDurationOptions, String thumbnailUrl, String sampleCheckAudioUrl,
            List<TestVersionSummary> versionHistory, List<AuthoringTestPart> parts,
            Map<String, AuthoringAnswerKey> answerKeys, TestWorkingDraft workingDraft, int version) {}

    public record CreateDraftTestRequest(
            @NotBlank @Size(max = 220) String title,
            @Size(max = 120) String collectionGroup,
            UUID conversionTableId) {}

    public record UpdateTestRequest(
            @NotBlank @Size(max = 220) String title,
            @Size(max = 120) String collectionGroup,
            @Size(max = 60) String difficulty,
            UUID conversionTableId,
            @Min(1) Integer durationMinutes,
            Boolean allowPartSelection,
            List<Integer> availableDurationOptions,
            String thumbnailUrl,
            String sampleCheckAudioUrl,
            @NotNull List<AuthoringTestPart> parts,
            @NotNull Map<String, AuthoringAnswerKey> answerKeys,
            @NotNull @Min(1) Integer version) {}

    public record PublishTestRequest(String changeNote) {}

    public record UpdateTestStatusRequest(@NotNull TestStatus status) {}
}
