package englishcenter.modules.toeic.service;

import static org.mockito.Mockito.*;

import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.toeic.dto.ToeicExamDtos.*;
import englishcenter.modules.toeic.repository.ToeicConversionRepository;
import englishcenter.modules.toeic.repository.ToeicExamRepository;
import englishcenter.modules.toeic.repository.ToeicExamRepository.AttemptRow;
import englishcenter.modules.toeic.repository.ToeicExamRepository.AudioStateRow;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ToeicExamTimingTests {
    private final OffsetDateTime now = OffsetDateTime.parse("2026-12-23T10:00:00+07:00");
    private final UUID student = UUID.randomUUID(), attempt = UUID.randomUUID(), question = UUID.randomUUID();
    private final ToeicExamRepository repo = mock(ToeicExamRepository.class);
    private final AuthUserSession user = mock(AuthUserSession.class);
    private final ToeicExamService service = new ToeicExamService(repo, mock(ToeicConversionRepository.class),
            Clock.fixed(now.toInstant(), now.getOffset()));

    private void session(OffsetDateTime deadline, OffsetDateTime paused) {
        when(user.portalType()).thenReturn("CLIENT");
        when(user.role()).thenReturn("STUDENT");
        when(user.scopeType()).thenReturn("CLIENT");
        when(user.studentId()).thenReturn(student);
        var row = new AttemptRow(attempt, student, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "test", "test", "Test", "custom_parts", "[1]", 15, now.minusMinutes(5), deadline, paused, null,
                "in_progress", "[1]", 1, "questions", question, false, false);
        when(repo.lockAttempt(attempt, student)).thenReturn(Optional.of(row));
        when(repo.findAttempt(attempt, student)).thenReturn(Optional.of(row));
        when(repo.parseIntList("[1]")).thenReturn(List.of(1));
        when(repo.loadAudioStates(attempt)).thenReturn(List.of(
                new AudioStateRow("group", 1, "audio.mp3", "PLAYING", now.minusMinutes(1), null)));
    }

    private void checkpoint() {
        service.saveProgress(user, attempt, new SaveAttemptProgressRequest(
                null, null, null, null, null, null, question, true, null, null));
    }

    @Test
    void reloadFreezesServerTimeOnTheSameQuestion() {
        session(now.plusMinutes(10), null);
        checkpoint();
        verify(repo).updateAttemptProgress(attempt, now.plusMinutes(10), now, List.of(1), 1, "questions", question, false, false);
    }

    @Test
    void repeatedPauseDoesNotLoseTimeAndPlaybackRestoresFractionalSeconds() {
        var paused = now.minusNanos(2_750_000_000L);
        var deadline = now.plusMinutes(10);
        session(deadline, paused);
        checkpoint();
        verify(repo).updateAttemptProgress(attempt, deadline, paused, List.of(1), 1, "questions", question, false, false);
        var playing = new AudioGroupStateInput("group", 1, null, AudioPlaybackStatus.PLAYING);
        service.saveProgress(user, attempt, new SaveAttemptProgressRequest(
                null, null, Map.of("group", playing), null, null, null, null, null, null, null));
        verify(repo).updateAttemptProgress(attempt, deadline.plusNanos(2_750_000_000L), null,
                List.of(1), 1, "questions", question, false, false);
    }

    @Test
    void reloadAfterDeadlineCannotPauseAnExpiredAttempt() {
        session(now, null);
        checkpoint();
        verify(repo).updateAttemptProgress(attempt, now, null, List.of(1), 1, "questions", question, false, false);
    }
}
