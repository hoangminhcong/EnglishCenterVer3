package englishcenter.modules.iam.controller;

import java.util.UUID;

import englishcenter.common.pagination.PageQuery;
import englishcenter.modules.iam.dto.AdminRequests.*;
import englishcenter.modules.iam.dto.AdminResponses.*;
import englishcenter.modules.iam.dto.ManagedUserAccountDto;
import englishcenter.modules.iam.service.AdminAccountService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import static org.springframework.http.HttpStatus.CREATED;

@RestController
@RequestMapping("/staff")
public class AdminAccountController {
    private final AdminAccountService service;

    public AdminAccountController(AdminAccountService service) {
        this.service = service;
    }

    @GetMapping("/roles")
    Matrix roles(@AuthenticationPrincipal SessionPrincipal caller) {
        return service.roles(caller.user());
    }

    @GetMapping("/users")
    Accounts list(@AuthenticationPrincipal SessionPrincipal caller, @Valid @ModelAttribute Filter filter,
                  @Valid @ModelAttribute PageQuery page) {
        return service.list(caller.user(), filter, page);
    }

    @PostMapping("/users")
    ResponseEntity<Created> create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody Create input) {
        return ResponseEntity.status(CREATED).cacheControl(CacheControl.noStore()).body(service.create(caller, input));
    }

    @PatchMapping("/users/{id}")
    ManagedUserAccountDto update(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                                 @Valid @RequestBody Update input) {
        return service.update(caller, id, input);
    }

    @PostMapping("/users/{id}/lock")
    ManagedUserAccountDto lock(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                               @Valid @RequestBody(required = false) StatusChange input) {
        return service.changeStatus(caller, id, true, input);
    }

    @PostMapping("/users/{id}/unlock")
    ManagedUserAccountDto unlock(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                                 @Valid @RequestBody(required = false) StatusChange input) {
        return service.changeStatus(caller, id, false, input);
    }

    @PostMapping("/users/{id}/password-reset")
    ResponseEntity<PasswordReset> reset(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.reset(caller, id));
    }
}
