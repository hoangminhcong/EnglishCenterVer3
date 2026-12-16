package englishcenter.modules.toeic.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.toeic.dto.ToeicAuthoringDtos.*;
import englishcenter.modules.toeic.service.ToeicConversionService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/staff/config/toeic/conversions")
public class ToeicConversionController {
    private final ToeicConversionService conversions;

    public ToeicConversionController(ToeicConversionService conversions) {
        this.conversions = conversions;
    }

    @GetMapping
    List<ConversionTable> list(@AuthenticationPrincipal SessionPrincipal caller) {
        return conversions.list(caller.user());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    ConversionTable create(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody UpsertConversionRequest request) {
        return conversions.create(caller.user(), request);
    }

    @PutMapping("/{id}")
    ConversionTable update(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody UpsertConversionRequest request) {
        return conversions.update(caller.user(), id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        conversions.delete(caller.user(), id);
    }

    @PostMapping("/{id}/activate")
    ConversionTable activate(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return conversions.activate(caller.user(), id);
    }
}
