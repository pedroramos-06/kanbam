package com.example.kanban.security;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

class SecurityErrorHandlersTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    private final SecurityErrorHandlers handlers = new SecurityErrorHandlers(objectMapper);

    @Test
    void unauthenticatedRequestWritesTheStandard401ErrorShape() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();

        handlers.commence(
                new MockHttpServletRequest(),
                response,
                new InsufficientAuthenticationException("Authentication required"));

        assertThat(response.getStatus()).isEqualTo(401);
        assertThat(response.getContentType()).startsWith(MediaType.APPLICATION_JSON_VALUE);
        JsonNode body = objectMapper.readTree(response.getContentAsString());
        assertThat(body.get("status").asInt()).isEqualTo(401);
        assertThat(body.get("code").asString()).isEqualTo("UNAUTHENTICATED");
        assertThat(body.get("message").asString()).isEqualTo("Authentication required");
        assertThat(body.has("columnId")).isFalse();
        assertThat(body.has("limit")).isFalse();
        assertThat(body.has("count")).isFalse();
    }

    @Test
    void forbiddenRequestWritesTheStandard403ErrorShape() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();

        handlers.handle(
                new MockHttpServletRequest(),
                response,
                new AccessDeniedException("Access denied"));

        assertThat(response.getStatus()).isEqualTo(403);
        assertThat(response.getContentType()).startsWith(MediaType.APPLICATION_JSON_VALUE);
        JsonNode body = objectMapper.readTree(response.getContentAsString());
        assertThat(body.get("status").asInt()).isEqualTo(403);
        assertThat(body.get("code").asString()).isEqualTo("FORBIDDEN");
        assertThat(body.get("message").asString()).isEqualTo("Access denied");
        assertThat(body.has("columnId")).isFalse();
        assertThat(body.has("limit")).isFalse();
        assertThat(body.has("count")).isFalse();
    }
}
