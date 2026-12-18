package com.example.kanban.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.support.AuthTestSupport;
import com.example.kanban.support.AuthTestSupport.AuthSession;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(SecurityConfigTest.ProbeController.class)
class SecurityConfigTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbc;

    private AuthTestSupport auth;

    private AuthSession alice;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        auth = new AuthTestSupport(mockMvc, objectMapper);
        alice = auth.signUp("alice");
    }

    @Test
    void passwordEncoderHashesWithBcrypt() {
        String encoded = passwordEncoder.encode("correct horse battery staple");

        assertThat(encoded).isNotEqualTo("correct horse battery staple");
        assertThat(encoded).startsWith("$2");
        assertThat(passwordEncoder.matches("correct horse battery staple", encoded)).isTrue();
        assertThat(passwordEncoder.matches("wrong password", encoded)).isFalse();
    }

    @Test
    void apiRequestWithoutASessionReturns401Unauthenticated() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/test/probe")).andReturn();

        auth.assertUnauthenticated(result);
    }

    @Test
    void apiRequestWithASessionSucceeds() throws Exception {
        mockMvc.perform(alice.authorize(get("/api/test/probe")))
                .andExpect(status().isNoContent());
    }

    @Test
    void apiMutationWithoutCsrfTokenReturns403Forbidden() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/test/probe").session(alice.session()))
                .andReturn();

        auth.assertForbidden(result);
    }

    @Test
    void apiMutationWithSessionAndMatchingCookieAndHeaderSucceeds() throws Exception {
        mockMvc.perform(alice.authorizeWithCsrf(post("/api/test/probe")))
                .andExpect(status().isNoContent());
    }

    @RestController
    static class ProbeController {

        @GetMapping("/api/test/probe")
        void safeProbe(HttpServletResponse response) {
            response.setStatus(HttpServletResponse.SC_NO_CONTENT);
        }

        @PostMapping("/api/test/probe")
        void mutationProbe(HttpServletResponse response) {
            response.setStatus(HttpServletResponse.SC_NO_CONTENT);
        }
    }
}
