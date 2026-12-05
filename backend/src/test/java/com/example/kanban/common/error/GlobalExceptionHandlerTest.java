package com.example.kanban.common.error;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.assertj.core.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@WebMvcTest(controllers = GlobalExceptionHandlerTest.TestErrorController.class)
@Import(GlobalExceptionHandlerTest.TestErrorController.class)
class GlobalExceptionHandlerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void errorCodesCarryTheSpecHttpStatuses() {
        Assertions.assertThat(ErrorCode.WIP_LIMIT_EXCEEDED.status()).isEqualTo(HttpStatus.CONFLICT);
        Assertions.assertThat(ErrorCode.LIMIT_BELOW_CARD_COUNT.status()).isEqualTo(HttpStatus.CONFLICT);
        Assertions.assertThat(ErrorCode.REORDER_NOT_ALLOWED_WHILE_SORTED.status()).isEqualTo(HttpStatus.CONFLICT);
        Assertions.assertThat(ErrorCode.VALIDATION_FAILED.status()).isEqualTo(HttpStatus.BAD_REQUEST);
        Assertions.assertThat(ErrorCode.NOT_FOUND.status()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void beanValidationFailureReturns400ValidationFailed() throws Exception {
        mockMvc.perform(post("/test/errors/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"  \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").value("name is required"))
                .andExpect(jsonPath("$.columnId").doesNotExist())
                .andExpect(jsonPath("$.limit").doesNotExist())
                .andExpect(jsonPath("$.count").doesNotExist());
    }

    @Test
    void malformedJsonReturns400ValidationFailed() throws Exception {
        mockMvc.perform(post("/test/errors/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": "))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.columnId").doesNotExist());
    }

    @Test
    void typeMismatchReturns400ValidationFailed() throws Exception {
        mockMvc.perform(get("/test/errors/number").param("value", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.columnId").doesNotExist());
    }

    @Test
    void businessExceptionWithNotFoundReturns404InTheStandardShape() throws Exception {
        mockMvc.perform(get("/test/errors/not-found"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                .andExpect(jsonPath("$.message").value("Board 42 not found"))
                .andExpect(jsonPath("$.columnId").doesNotExist())
                .andExpect(jsonPath("$.limit").doesNotExist())
                .andExpect(jsonPath("$.count").doesNotExist());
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

        record NameRequest(@NotBlank(message = "name is required") String name) {}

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
    }
}
