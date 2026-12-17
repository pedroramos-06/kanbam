package com.example.kanban.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockCookie;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(SecurityConfigTest.ProbeController.class)
class SecurityConfigTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void passwordEncoderHashesWithBcrypt() {
        String encoded = passwordEncoder.encode("correct horse battery staple");

        assertThat(encoded).isNotEqualTo("correct horse battery staple");
        assertThat(encoded).startsWith("$2");
        assertThat(passwordEncoder.matches("correct horse battery staple", encoded)).isTrue();
        assertThat(passwordEncoder.matches("wrong password", encoded)).isFalse();
    }

    @Test
    void csrfRejectsAnAuthMutationWithoutAToken() throws Exception {
        mockMvc.perform(post("/api/auth/probe"))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.message").isString());
    }

    @Test
    void csrfAcceptsAnAuthMutationWithMatchingCookieAndHeader() throws Exception {
        mockMvc.perform(post("/api/auth/probe")
                        .cookie(new MockCookie("XSRF-TOKEN", "test-token"))
                        .header("X-XSRF-TOKEN", "test-token"))
                .andExpect(status().isNoContent());
    }

    @Test
    void csrfDoesNotProtectSafeAuthRequests() throws Exception {
        mockMvc.perform(get("/api/auth/probe"))
                .andExpect(status().isNoContent());
    }

    @Test
    void existingApiMutationsStayOpenDuringStagedRollout() throws Exception {
        mockMvc.perform(post("/api/test/probe"))
                .andExpect(status().isNoContent());
    }

    @RestController
    static class ProbeController {

        @GetMapping("/api/auth/probe")
        void safeAuthProbe(HttpServletRequest request, HttpServletResponse response) {
            if (request.getSession(false) != null) {
                request.getSession(false).invalidate();
            }
            response.setStatus(HttpServletResponse.SC_NO_CONTENT);
        }

        @PostMapping("/api/auth/probe")
        void authProbe(HttpServletResponse response) {
            response.setStatus(HttpServletResponse.SC_NO_CONTENT);
        }

        @PostMapping("/api/test/probe")
        void openProbe(HttpServletResponse response) {
            response.setStatus(HttpServletResponse.SC_NO_CONTENT);
        }
    }
}
