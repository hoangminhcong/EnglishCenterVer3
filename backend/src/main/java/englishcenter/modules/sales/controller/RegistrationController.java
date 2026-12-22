package englishcenter.modules.sales.controller;

import java.util.UUID;

import englishcenter.common.pagination.PageQuery;
import englishcenter.common.validation.IdempotencyKey;
import englishcenter.modules.sales.dto.RegistrationDtos.*;
import englishcenter.modules.sales.service.RegistrationService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
public class RegistrationController {
    private static final String REGISTRATIONS = "/staff/sales/registrations";
    private final RegistrationService registrations;

    public RegistrationController(RegistrationService registrations) {
        this.registrations = registrations;
    }

    @GetMapping("/registration-options")
    Options options(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam Kind kind,
                    @RequestParam(required = false) UUID courseId, @RequestParam(required = false) UUID comboId,
                    @RequestParam(required = false) UUID leadId, @RequestParam(required = false) UUID registrationId) {
        return registrations.options(caller.user(), kind, courseId, comboId, leadId, registrationId);
    }

    @GetMapping(REGISTRATIONS)
    RegistrationList list(@AuthenticationPrincipal SessionPrincipal caller,
                          @RequestParam(required = false) @Min(1) @Max(12) Integer month,
                          @RequestParam(required = false) @Min(2020) Integer year,
                          @Valid @ModelAttribute PageQuery page) {
        return registrations.list(caller.user(), month, year, page);
    }

    @GetMapping(REGISTRATIONS + "/{id}")
    Registration detail(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return registrations.detail(caller.user(), id);
    }

    @PostMapping(REGISTRATIONS + "/preview")
    Preview preview(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody RegistrationRequest body) {
        return registrations.preview(caller.user(), body);
    }

    @PostMapping(REGISTRATIONS)
    @ResponseStatus(HttpStatus.CREATED)
    Registration create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody RegistrationRequest body,
                        @RequestHeader(name = "Idempotency-Key", required = false) @IdempotencyKey String key) {
        return registrations.create(caller.user(), body, key);
    }

    @PutMapping(REGISTRATIONS + "/{id}")
    Registration update(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                        @Valid @RequestBody RegistrationRequest body) {
        return registrations.update(caller.user(), id, body);
    }

    @PostMapping(REGISTRATIONS + "/{id}/status")
    Registration cancel(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                        @Valid @RequestBody CancelRequest body) {
        return registrations.cancel(caller.user(), id, body);
    }
}
