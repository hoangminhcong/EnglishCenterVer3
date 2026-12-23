package englishcenter.modules.toeic.dto;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.*;

public final class ToeicExamDtos {
    private ToeicExamDtos() {}

    public enum PracticeMode { full, custom_parts }
    public enum SubmitReason { submitted, expired }
    public enum AttemptStage { part_intro, questions }
    public enum AudioPlaybackStatus { NOT_PLAYED, PLAYING, COMPLETED, LOCKED }
    public enum HistorySortOrder { newest, oldest }

    public record PublicTestOption(UUID id, String label, String text, String imageUrl) {}

    public record PublicTestQuestion(UUID id, int questionNumber, int partNumber, UUID groupId,
            String questionText, String audioUrl, Integer audioDurationSeconds, String imageUrl,
            String imageAlt, List<PublicTestOption> options, int displayOrder) {}

    public record PublicQuestionGroup(UUID id, int partNumber, String groupTitle, String audioGroupId,
            String passageText, List<String> passages, String audioUrl, Integer audioDurationSeconds,
            String imageUrl, String imageAlt, List<PublicTestQuestion> questions, int displayOrder) {}

    public record PublicTestPart(UUID id, int partNumber, String section, String partName,
            List<String> instructions, int questionCount, boolean allowStandaloneSelection,
            List<PublicQuestionGroup> questionGroups, int displayOrder) {}

    public record PublicTestCatalogItem(UUID id, String code, String slug, String title,
            String collectionGroup, String skillCategory, String difficulty, int durationMinutes,
            int totalQuestions, int standardTotalQuestions, int attemptsCount, String status,
            int activeVersionNumber, String thumbnailUrl) {}

    public record PublicTestDetail(UUID id, String code, String slug, String title,
            String collectionGroup, String skillCategory, String difficulty, int durationMinutes,
            int totalQuestions, int standardTotalQuestions, int attemptsCount, String status,
            int activeVersionNumber, String thumbnailUrl, UUID testVersionId, boolean allowPartSelection,
            List<Integer> availableDurationOptions, String sampleCheckAudioUrl,
            List<PublicTestPart> parts) {}

    public record AudioGroupState(String audioGroupId, int partNumber, String audioUrl, String status,
            OffsetDateTime startedAt, OffsetDateTime completedAt) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record TestAttemptDto(UUID id, UUID studentId, UUID testId, UUID testVersionId, String testSlug,
            String testCode, String testTitle, String practiceMode, List<Integer> selectedParts,
            int selectedDurationMinutes, OffsetDateTime startedAt, OffsetDateTime deadlineAt,
            OffsetDateTime timerPausedAt, OffsetDateTime submittedAt, String status,
            Map<String, String> answers, List<String> flaggedQuestionIds,
            Map<String, AudioGroupState> audioStates, List<Integer> introducedParts,
            int currentPartNumber, String currentStage, UUID currentQuestionId,
            boolean listeningCompleted, boolean listeningJustCompletedNotice) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record InProgressAttemptResponse(TestAttemptDto attempt) {}

    public record StartAttemptRequest(
            @NotNull UUID testId,
            @NotNull PracticeMode practiceMode,
            @NotEmpty List<@NotNull @Min(1) @Max(7) Integer> selectedParts,
            @NotNull @Min(5) @Max(180) Integer selectedDurationMinutes) {}

    public record AudioGroupStateInput(String audioGroupId, Integer partNumber, String audioUrl,
            @NotNull AudioPlaybackStatus status) {}

    public record SaveAttemptProgressRequest(
            Map<String, String> answers,
            List<String> flaggedQuestionIds,
            Map<String, AudioGroupStateInput> audioStates,
            List<@Min(1) @Max(7) Integer> introducedParts,
            @Min(1) @Max(7) Integer currentPartNumber,
            AttemptStage currentStage,
            UUID currentQuestionId,
            Boolean pauseForReload,
            Boolean listeningCompleted,
            Boolean listeningJustCompletedNotice) {}

    public record SubmitAttemptRequest(SubmitReason reason) {}

    public record PartPerformanceStat(int partNumber, String partTitle, String englishTitle,
            String section, int totalQuestions, int correctCount, int incorrectCount,
            int unansweredCount, double accuracyPercent, String evaluation) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record QuestionReviewDetail(UUID questionId, int questionNumber, int partNumber,
            UUID selectedOptionId, UUID correctOptionId, boolean isCorrect, boolean isFlagged,
            String explanation, String transcript, String translation) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record TestAttemptResultDto(UUID attemptId, UUID testId, UUID testVersionId, String testSlug,
            String testCode, String testTitle, String practiceMode, boolean isFullTestScoreEligible,
            List<Integer> selectedParts, int selectedDurationMinutes, OffsetDateTime startedAt,
            OffsetDateTime deadlineAt, OffsetDateTime submittedAt, int actualDurationSeconds,
            String status, int totalQuestions, int answeredCount, int correctCount, int incorrectCount,
            int unansweredCount, double accuracyPercent, int listeningCorrect, int listeningTotal,
            int readingCorrect, int readingTotal, Integer convertedListeningScore,
            Integer convertedReadingScore, Integer convertedTotalScore,
            List<PartPerformanceStat> partStats, List<Integer> strongParts,
            List<Integer> improvementParts, Map<String, QuestionReviewDetail> reviews) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record TestHistoryRecordDto(TestAttemptDto attempt, TestAttemptResultDto result,
            int attemptSequenceNumber) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record TestHistoryDetailDto(TestAttemptDto attempt, TestAttemptResultDto result,
            PublicTestDetail test) {}
}
