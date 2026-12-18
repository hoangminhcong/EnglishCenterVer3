package englishcenter.modules.courses.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record CourseDetails(
        @Size(max = 2048) String bannerImage,
        @Valid Introduction introduction,
        @Valid Benefits benefits,
        @Valid Outcomes expectedOutcomes,
        @Valid TeachingMethod teachingMethod,
        @Size(max = 100) List<@NotNull @Valid Module> curriculum,
        @Size(max = 100) List<@NotNull @Valid Picture> gallery,
        @Size(max = 100) List<@NotNull @Valid Testimonial> testimonials,
        @Size(max = 100) List<@NotNull @Valid Faq> faqs) {

    public record Introduction(@Size(max = 180) String heading,
            @NotNull @Size(max = 100) List<@NotBlank @Size(max = 5000) String> paragraphs,
            @Size(max = 100) List<@NotNull @Valid Bullet> bullets,
            @Size(max = 100) List<@NotNull @Valid Picture> images) {}

    public record Bullet(@NotBlank @Size(max = 64) String id, @Size(max = 500) String lead,
            @NotBlank @Size(max = 5000) String text) {}

    public record Picture(@NotBlank @Size(max = 2048) String src, @Size(max = 500) String alt,
            @Size(max = 500) String caption) {}

    public record Benefits(@Size(max = 180) String heading, @Size(max = 2048) String image,
            @Size(max = 500) String imageAlt, @NotNull @Size(max = 100) List<@NotNull @Valid Benefit> items) {}

    public record Benefit(@NotBlank @Size(max = 64) String id, @NotBlank @Size(max = 180) String title,
            @NotBlank @Size(max = 5000) String description) {}

    public record Outcomes(@Size(max = 180) String heading,
            @NotNull @Size(max = 100) List<@NotBlank @Size(max = 5000) String> items, @Valid Media media) {}

    public record Media(@Size(max = 2048) String thumbnailUrl, @Size(max = 2048) String videoUrl,
            @Size(max = 180) String title, @Size(max = 80) String durationLabel) {}

    public record TeachingMethod(@Size(max = 180) String heading,
            @NotNull @Size(max = 100) List<@NotBlank @Size(max = 5000) String> paragraphs,
            @Size(max = 100) List<@NotBlank @Size(max = 5000) String> highlights) {}

    public record Module(@NotBlank @Size(max = 64) String id, @NotBlank @Size(max = 180) String title,
            @Size(max = 80) String sessions, @NotNull @Size(max = 100) List<@NotBlank @Size(max = 5000) String> topics) {}

    public record Testimonial(@NotBlank @Size(max = 64) String id, @NotBlank @Size(max = 180) String studentName,
            @NotBlank @Size(max = 80) String score, @Size(max = 180) String schoolOrWork,
            @NotBlank @Size(max = 5000) String comment) {}

    public record Faq(@NotBlank @Size(max = 64) String id, @NotBlank @Size(max = 500) String question,
            @NotBlank @Size(max = 5000) String answer) {}
}
