package englishcenter.modules.cms;

import java.time.Clock;
import java.util.List;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.infrastructure.storage.SupabaseStorage;
import englishcenter.modules.cms.repository.MediaRepository;
import englishcenter.modules.cms.service.MediaService;
import englishcenter.modules.iam.dto.AuthUserSession;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.mock.web.MockMultipartFile;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class MediaServiceTests {
    @Test
    void removesOnlyNewUploadIfMetadataFails() {
        var storage = mock(SupabaseStorage.class);
        var db = mock(MediaRepository.class);
        var service = new MediaService(storage, db, Clock.systemUTC());
        var user = new AuthUserSession(UUID.randomUUID(), null, UUID.randomUUID(), "admin", "", "", "",
                "STAFF", "STAFF", "ADMIN", "ALL", null, List.of("tests.update"), "/", false);
        doThrow(new DataAccessResourceFailureException("test")).when(db).insert(any(), any(), any());
        var file = new MockMultipartFile("file", "a.wav", "audio/wav", "RIFFxxxxWAVEdata".getBytes());
        assertThatThrownBy(() -> service.upload(user, "TEST_AUDIO", file))
                .isInstanceOf(DataAccessResourceFailureException.class);
        var key = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(storage).upload(key.capture(), eq("audio/wav"), any());
        verify(storage).remove(key.getValue());
    }

    @Test
    void missingConfigurationNeverFallsBackToLocalStorage() {
        assertThatThrownBy(() -> new SupabaseStorage("", "", "").upload("name", "image/png", new byte[1]))
                .isInstanceOf(ApiException.class);
    }
}
