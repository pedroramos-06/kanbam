package com.example.kanban.common.error;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.security.SecurityConfig;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.assertj.core.api.Assertions;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@WebMvcTest(controllers = GlobalExceptionHandlerTest.TestErrorController.class)
@Import({ GlobalExceptionHandlerTest.TestErrorController.class, SecurityConfig.class })
class GlobalExceptionHandlerTest {

    @Autowired
    private MockMvc mockMvc;

    @ParameterizedTest
    @EnumSource(ErrorCode.class)
    void errorCodesCarryTheSpecHttpStatuses(ErrorCode code) {
        HttpStatus expected = switch (code) {
            case WIP_LIMIT_EXCEEDED, LIMIT_BELOW_CARD_COUNT, REORDER_NOT_ALLOWED_WHILE_SORTED, USERNAME_TAKEN, ALREADY_MEMBER -> HttpStatus.CONFLICT;
            case UNAUTHENTICATED, INVALID_CREDENTIALS -> HttpStatus.UNAUTHORIZED;
            case VALIDATION_FAILED -> HttpStatus.BAD_REQUEST;
            case FORBIDDEN -> HttpStatus.FORBIDDEN;
            case NOT_FOUND -> HttpStatus.NOT_FOUND;
        };

        Assertions.assertThat(code.status()).isEqualTo(expected);
    }

    @Test
    void beanValidationFailureReturns400ValidationFailed() throws Exception {
        mockMvc.perform(post("/test/errors/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"  \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").value("name is required"));
    }

    @Test
    void malformedJsonReturns400ValidationFailed() throws Exception {
        mockMvc.perform(post("/test/errors/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": "))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void typeMismatchReturns400ValidationFailed() throws Exception {
        mockMvc.perform(get("/test/errors/number").param("value", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void notFoundBodyContainsExactlyTheStandardFields() throws Exception {
        mockMvc.perform(get("/test/errors/not-found"))
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Board 42 not found"}""",
                        JsonCompareMode.STRICT));
    }

    @Test
    void unknownPathReturns404NotFoundInTheStandardShape() throws Exception {
        mockMvc.perform(get("/does-not-exist"))
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Resource not found"}""",
                        JsonCompareMode.STRICT));
    }

    @Test
    void oversizedMultipartReturns400ValidationFailed() throws Exception {
        mockMvc.perform(get("/test/errors/upload-too-large"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void malformedMultipartReturns400ValidationFailed() throws Exception {
        mockMvc.perform(get("/test/errors/multipart-error"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void wipErrorCarriesColumnLimitAndCount() throws Exception {
        mockMvc.perform(get("/test/errors/wip"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.code").value("WIP_LIMIT_EXCEEDED"))
                .andExpect(jsonPath("$.message").value("Column 'Doing' is full (3/3)."))
                .andExpect(jsonPath("$.columnId").value(7))
                .andExpect(jsonPath("$.limit").value(3))
                .andExpect(jsonPath("$.count").value(3));
    }

    @RestController
    @RequestMapping("/test/errors")
    static class TestErrorController {

        record NameRequest(@NotBlank(message = "is required") String name) {}

        @PostMapping("/validate")
        void validate(@Valid @RequestBody NameRequest request) {}

        @GetMapping("/number")
        void number(@RequestParam Integer value) {}

        @GetMapping("/not-found")
        void notFound() {
            throw new BusinessException(ErrorCode.NOT_FOUND, "Board 42 not found");
        }

        @GetMapping("/wip")
        void wip() {
            throw new BusinessException(
                    ErrorCode.WIP_LIMIT_EXCEEDED, "Column 'Doing' is full (3/3).", 7L, 3, 3);
        }

        @GetMapping("/upload-too-large")
        void uploadTooLarge() {
            throw new MaxUploadSizeExceededException(2 * 1024 * 1024);
        }

        @GetMapping("/multipart-error")
        void multipartError() {
            throw new MultipartException("Malformed multipart request");
        }
    }
}
