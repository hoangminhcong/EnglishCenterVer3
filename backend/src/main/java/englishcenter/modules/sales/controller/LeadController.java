package englishcenter.modules.sales.controller;

import java.util.UUID;

import englishcenter.common.pagination.PageQuery;
import englishcenter.modules.sales.dto.LeadDtos.*;
import englishcenter.modules.sales.service.LeadService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/staff/sales")
public class LeadController {
    private final LeadService leads;

    public LeadController(LeadService leads) {
        this.leads = leads;
    }

    @GetMapping("/dashboard")
    Dashboard dashboard(@AuthenticationPrincipal SessionPrincipal caller) {
        return leads.dashboard(caller.user());
    }

    @GetMapping("/leads")
    LeadList list(@AuthenticationPrincipal SessionPrincipal caller,
                  @RequestParam(defaultValue = "MINE") Bucket bucket, @RequestParam(required = false) String q,
                  @RequestParam(defaultValue = "false") boolean availableOnly,
                  @RequestParam(required = false) UUID registrationId,
                  @Valid @ModelAttribute PageQuery page) {
        return leads.list(caller.user(), bucket, q, page, availableOnly, registrationId);
    }

    @GetMapping("/leads/{id}")
    Lead detail(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return leads.detail(caller.user(), id);
    }

    @GetMapping("/leads/duplicates")
    Duplicates duplicates(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam(required = false) String phone,
                          @RequestParam(required = false) String email, @RequestParam(required = false) UUID excludeLeadId) {
        return leads.duplicates(caller.user(), phone, email, excludeLeadId);
    }

    @PostMapping("/leads")
    @ResponseStatus(HttpStatus.CREATED)
    Lead create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody UpsertLeadRequest body) {
        return leads.save(caller.user(), null, body);
    }

    @PatchMapping("/leads/{id}")
    Lead update(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                @Valid @RequestBody UpsertLeadRequest body) {
        return leads.save(caller.user(), id, body);
    }

    @PostMapping("/leads/{id}/claim")
    Lead claim(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return leads.claim(caller.user(), id);
    }
}
