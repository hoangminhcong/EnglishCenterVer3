package englishcenter.modules.promotions.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.promotions.dto.PromotionDtos.*;
import englishcenter.modules.promotions.service.PromotionPricing;
import englishcenter.modules.promotions.service.PromotionService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
public class PromotionController {
    private static final String ADMIN = "/staff/promotions";
    private final PromotionService service;
    private final PromotionPricing pricing;

    public PromotionController(PromotionService service, PromotionPricing pricing) {
        this.service = service;
        this.pricing = pricing;
    }

    @GetMapping("/public/course-prices")
    List<Price> prices() {
        return pricing.published();
    }

    @GetMapping(ADMIN)
    Catalog list(@AuthenticationPrincipal SessionPrincipal caller) {
        return service.catalog(caller.user());
    }

    @PostMapping(ADMIN)
    @ResponseStatus(HttpStatus.CREATED)
    Program create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody Terms input) {
        return service.save(caller.user(),null,input);
    }

    @PutMapping(ADMIN + "/{id}")
    Program update(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                   @Valid @RequestBody Terms input) {
        return service.save(caller.user(),id,input);
    }

    @PatchMapping(ADMIN + "/{id}/status")
    Program change(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                   @Valid @RequestBody Switch input) {
        return service.change(caller.user(),id,input);
    }

    @GetMapping(ADMIN + "/{id}/usages")
    List<Usage> history(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return service.history(caller.user(),id);
    }
}
