package englishcenter.infrastructure.storage;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

import englishcenter.common.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class SupabaseStorage {
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
    private final String base;
    private final String bucket;
    private final String key;

    public SupabaseStorage(@Value("${app.storage.url:}") String url,
                           @Value("${app.storage.bucket:}") String bucket,
                           @Value("${app.storage.key:}") String key) {
        this.base = url.strip().replaceAll("/+$", "");
        this.bucket = bucket.strip();
        this.key = key.strip();
    }

    public String upload(String path, String type, byte[] content) {
        var request = request(path).header("Content-Type", type).header("x-upsert", "false")
                .POST(HttpRequest.BodyPublishers.ofByteArray(content)).build();
        send(request);
        return base + "/storage/v1/object/public/" + bucket + "/" + path;
    }

    public void remove(String path) {
        send(request(path).DELETE().build());
    }

    private HttpRequest.Builder request(String path) {
        if (key.isBlank() || !bucket.matches("[A-Za-z0-9_-]+")
                || !(base.matches("https://[A-Za-z0-9.-]+(:[0-9]+)?") || base.matches("http://127[.]0[.]0[.]1:[0-9]+"))) {
            throw unavailable();
        }
        var builder = HttpRequest.newBuilder(URI.create(base + "/storage/v1/object/" + bucket + "/" + path))
                .timeout(Duration.ofSeconds(50)).header("apikey", key);
        if (!key.startsWith("sb_secret_")) builder.header("Authorization", "Bearer " + key);
        return builder;
    }

    private void send(HttpRequest request) {
        try {
            int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
            if (status < 200 || status >= 300) throw unavailable();
        } catch (IOException failure) {
            throw unavailable();
        } catch (InterruptedException failure) {
            Thread.currentThread().interrupt();
            throw unavailable();
        }
    }

    private static ApiException unavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Kho tệp chưa sẵn sàng.");
    }
}
