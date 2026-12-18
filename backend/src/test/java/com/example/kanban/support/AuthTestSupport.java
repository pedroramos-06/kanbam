package com.example.kanban.support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Authenticated test support for MockMvc tests: creates users through the real
 * signup/login API, keeps the session and CSRF token together, and asserts the
 * standard 401/403 error shapes. It never disables security or CSRF.
 */
public final class AuthTestSupport {

    public static final String DEFAULT_PASSWORD = "correct horse battery";

    private final MockMvc mockMvc;

    private final ObjectMapper objectMapper;

    public AuthTestSupport(MockMvc mockMvc, ObjectMapper objectMapper) {
        this.mockMvc = mockMvc;
        this.objectMapper = objectMapper;
    }

    /** Fetches a fresh CSRF cookie from the public bootstrap endpoint. */
    public Cookie csrfToken() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isNoContent())
                .andReturn();
        Cookie cookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertThat(cookie).as("GET /api/auth/csrf sets the XSRF-TOKEN cookie").isNotNull();
        return cookie;
    }

    public AuthSession signUp(String username) throws Exception {
        return signUp(username, username, DEFAULT_PASSWORD);
    }

    public AuthSession signUp(String username, String displayName) throws Exception {
        return signUp(username, displayName, DEFAULT_PASSWORD);
    }

    /** Signs a user up through the real API and returns its session and CSRF token. */
    public AuthSession signUp(String username, String displayName, String password) throws Exception {
        Cookie csrf = csrfToken();
        MvcResult result = mockMvc.perform(withCsrf(post("/api/auth/signup"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson(username, displayName, password)))
                .andExpect(status().isCreated())
                .andReturn();
        return sessionFrom(result, csrf);
    }

    public AuthSession login(String username) throws Exception {
        return login(username, DEFAULT_PASSWORD);
    }

    /** Logs in through the real API and returns its session and CSRF token. */
    public AuthSession login(String username, String password) throws Exception {
        Cookie csrf = csrfToken();
        MvcResult result = mockMvc.perform(withCsrf(post("/api/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson(username, password)))
                .andExpect(status().isOk())
                .andReturn();
        return sessionFrom(result, csrf);
    }

    public MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder builder, Cookie csrf) {
        return builder.cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue());
    }

    /** Asserts the standard 401 UNAUTHENTICATED JSON error shape. */
    public void assertUnauthenticated(MvcResult result) throws Exception {
        assertError(result, 401, "UNAUTHENTICATED");
    }

    /** Asserts the standard 403 FORBIDDEN JSON error shape. */
    public void assertForbidden(MvcResult result) throws Exception {
        assertError(result, 403, "FORBIDDEN");
    }

    private void assertError(MvcResult result, int status, String code) throws Exception {
        assertThat(result.getResponse().getStatus()).as("status").isEqualTo(status);
        assertThat(result.getResponse().getContentType())
                .as("content type")
                .startsWith(MediaType.APPLICATION_JSON_VALUE);
        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        assertThat(body.get("status").asInt()).as("body status").isEqualTo(status);
        assertThat(body.get("code").asString()).as("body code").isEqualTo(code);
        assertThat(body.get("message").asString()).as("body message").isNotBlank();
        assertThat(body.has("columnId")).as("no columnId").isFalse();
        assertThat(body.has("limit")).as("no limit").isFalse();
        assertThat(body.has("count")).as("no count").isFalse();
    }

    private AuthSession sessionFrom(MvcResult result, Cookie csrf) throws Exception {
        JsonNode user = objectMapper.readTree(result.getResponse().getContentAsString());
        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
        assertThat(session).as("auth response starts a session").isNotNull();
        Cookie responseCsrf = result.getResponse().getCookie("XSRF-TOKEN");
        Cookie effectiveCsrf = responseCsrf == null ? csrf : responseCsrf;
        return new AuthSession(
                user.get("id").asLong(),
                user.get("username").asString(),
                user.get("displayName").asString(),
                session,
                effectiveCsrf);
    }

    private static String signupJson(String username, String displayName, String password) {
        return """
                {"username":"%s","displayName":"%s","password":"%s"}"""
                .formatted(username, displayName, password);
    }

    private static String loginJson(String username, String password) {
        return """
                {"username":"%s","password":"%s"}"""
                .formatted(username, password);
    }

    /**
     * An authenticated user's MockMvc session and CSRF token. Safe requests use
     * {@link #authorize} / {@link #authenticated()}; mutations use
     * {@link #authorizeWithCsrf} / {@link #authenticatedWithCsrf()}.
     */
    public record AuthSession(
            long userId,
            String username,
            String displayName,
            MockHttpSession session,
            Cookie csrf) {

        /** Applies the session to a safe (read-only) request. */
        public MockHttpServletRequestBuilder authorize(MockHttpServletRequestBuilder builder) {
            return builder.session(session);
        }

        /** Applies the session and CSRF cookie/header pair to a mutating request. */
        public MockHttpServletRequestBuilder authorizeWithCsrf(MockHttpServletRequestBuilder builder) {
            return authorize(builder).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue());
        }

        /** Session-only post-processor for safe requests. */
        public RequestPostProcessor authenticated() {
            return request -> {
                request.setSession(session);
                return request;
            };
        }

        /** Session and CSRF post-processor for mutating requests. */
        public RequestPostProcessor authenticatedWithCsrf() {
            return request -> {
                request.setSession(session);
                request.setCookies(csrf);
                request.addHeader("X-XSRF-TOKEN", csrf.getValue());
                return request;
            };
        }
    }
}
