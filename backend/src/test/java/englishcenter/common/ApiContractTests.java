package englishcenter.common;

import java.util.List;

import englishcenter.common.exception.ApiException;
import englishcenter.common.exception.GlobalExceptionHandler;
import englishcenter.common.pagination.PageQuery;
import englishcenter.common.pagination.PaginationMeta;
import englishcenter.common.response.MessageResponse;
import englishcenter.modules.iam.dto.RegisterStudentRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import org.junit.jupiter.api.Test;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ApiContractTests {

    @RestController
    static class Fixture {
        @PostMapping("/register")
        MessageResponse register(@Valid @RequestBody RegisterStudentRequest input) {
            return new MessageResponse("Thành công");
        }

        @GetMapping("/page")
        PaginationMeta page(@Valid @ModelAttribute PageQuery query) {
            var pageable = query.toPageRequest(Sort.by("id"));
            return PaginationMeta.from(new PageImpl<>(List.of(), pageable, 41));
        }

        @GetMapping("/failure")
        void failure(@RequestParam @Min(value = 1, message = "Tối thiểu là 1.") int type) {
            throw switch (type) {
                case 1 -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy học viên.");
                case 2 -> new OptimisticLockingFailureException("private SQL");
                default -> new IllegalStateException("private SQL");
            };
        }
    }

    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new Fixture())
            .setControllerAdvice(new GlobalExceptionHandler()).build();

    @Test
    void paginationDefaultsAndRoundTrip() throws Exception {
        mvc.perform(get("/page")).andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1)).andExpect(jsonPath("$.pageSize").value(20))
                .andExpect(jsonPath("$.total").value(41)).andExpect(jsonPath("$.totalPages").value(3));
        mvc.perform(get("/page?page=2&pageSize=100")).andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2)).andExpect(jsonPath("$.pageSize").value(100));
        var request = new PageQuery(2, 20).toPageRequest(Sort.by("id"));
        assertEquals(20L, request.getOffset());
        assertEquals(0, PaginationMeta.from(new PageImpl<>(List.of(), request, 0)).totalPages());
    }

    @Test
    void invalidPagesAreValidationErrors() throws Exception {
        for (String query : List.of("page=0", "pageSize=0", "pageSize=101", "pageSize=abc")) {
            mvc.perform(get("/page?" + query)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                    .andExpect(jsonPath("$.details[0].field").value(query.split("=")[0]));
        }
    }

    @Test
    void invalidBodyHasLocalizedDetailsWithoutRejectedValues() throws Exception {
        mvc.perform(post("/register").contentType(MediaType.APPLICATION_JSON).content("""
                {"fullName":"An","username":"anna","email":"private","phone":"0123456789","password":"abcdefgh"}
                """)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.statusCode").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.details[0].field").value("email"))
                .andExpect(jsonPath("$.details[0].message").value("Địa chỉ email không hợp lệ."))
                .andExpect(content().string(not(containsString("private"))))
                .andExpect(content().string(not(containsString("abcdefgh"))));
    }

    @Test
    void malformedInputDoesNotEchoContent() throws Exception {
        mvc.perform(post("/register").contentType(MediaType.APPLICATION_JSON).content("{private"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("BAD_REQUEST"))
                .andExpect(content().string(not(containsString("private"))));
        mvc.perform(get("/failure?type=wrong")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details[0].field").value("type"));
        mvc.perform(get("/failure?type=0")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details[0].message").value("Tối thiểu là 1."));
    }

    @Test
    void businessAndPersistenceFailuresPreserveOnlyPublicMessages() throws Exception {
        mvc.perform(get("/failure?type=1")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Không tìm thấy học viên."))
                .andExpect(jsonPath("$.details").doesNotExist());
        mvc.perform(get("/failure?type=2")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"))
                .andExpect(content().string(not(containsString("private"))));
        mvc.perform(get("/failure?type=3")).andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.statusCode").value(500))
                .andExpect(content().string(not(containsString("private"))));
    }
}
