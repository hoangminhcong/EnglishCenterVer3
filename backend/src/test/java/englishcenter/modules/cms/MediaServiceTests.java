package englishcenter.modules.cms;

import java.time.Clock;
import java.util.List;
import java.util.UUID;

import englishcenter.modules.cms.dto.MediaAssetDto;
import englishcenter.modules.cms.repository.MediaRepository;
import englishcenter.modules.cms.service.MediaService;
import englishcenter.modules.iam.dto.AuthUserSession;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.mock.web.MockMultipartFile;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class MediaServiceTests {
    @Test
    void storesBinaryBytesAndSha256InDatabase() {
        var db = mock(MediaRepository.class);
        var service = new MediaService(db, Clock.systemUTC());
        var user = new AuthUserSession(UUID.randomUUID(), null, UUID.randomUUID(), "admin", "", "", "",
                "STAFF", "STAFF", "ADMIN", "ALL", null, List.of("tests.update"), "/", false);
        byte[] payload = "RIFFxxxxWAVEdata".getBytes();
        var file = new MockMultipartFile("file", "a.wav", "audio/wav", payload);

        MediaAssetDto asset = service.upload(user, "TEST_AUDIO", file);

        var bytesCaptor = ArgumentCaptor.forClass(byte[].class);
        var shaCaptor = ArgumentCaptor.forClass(String.class);
        verify(db).insert(eq(user.userId()), anyString(), eq(asset), bytesCaptor.capture(), shaCaptor.capture());
        assertThat(bytesCaptor.getValue()).isEqualTo(payload);
        assertThat(shaCaptor.getValue()).hasSize(64);
        assertThat(asset.publicUrl()).isEqualTo("/api/v1/public/media/" + asset.id());
    }

    @Test
    void propagatesDatabaseErrorOnInsertFailure() {
        var db = mock(MediaRepository.class);
        var service = new MediaService(db, Clock.systemUTC());
        var user = new AuthUserSession(UUID.randomUUID(), null, UUID.randomUUID(), "admin", "", "", "",
                "STAFF", "STAFF", "ADMIN", "ALL", null, List.of("tests.update"), "/", false);
        doThrow(new DataAccessResourceFailureException("test"))
                .when(db).insert(any(), any(), any(), any(), any());
        var file = new MockMultipartFile("file", "a.wav", "audio/wav", "RIFFxxxxWAVEdata".getBytes());

        assertThatThrownBy(() -> service.upload(user, "TEST_AUDIO", file))
                .isInstanceOf(DataAccessResourceFailureException.class);
    }
}
