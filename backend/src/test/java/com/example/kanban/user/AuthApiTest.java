package com.example.kanban.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthApiTest {

    private static final String PASSWORD = "correct horse battery";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private UserRepository users;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private ObjectMapper objectMapper;

    @BeforeEach
    void clearUsers() {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
    }

    @Test
    void signupCreatesAUserReturnsUserResponseAndStartsASession() throws Exception {
        Cookie csrf = csrfToken();

        MvcResult result = mockMvc.perform(withCsrf(post("/api/auth/signup"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson("  Alice_1  ", "  Alice Example  ", PASSWORD)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.username").value("alice_1"))
                .andExpect(jsonPath("$.displayName").value("Alice Example"))
                .andExpect(jsonPath("$.avatarUrl").value(nullValue()))
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.avatarKey").doesNotExist())
                .andReturn();

        assertThat(result.getResponse().getContentAsString())
                .doesNotContain(PASSWORD, "passwordHash", "avatarKey");

        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
        assertThat(session).isNotNull();

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alice_1"))
                .andExpect(jsonPath("$.displayName").value("Alice Example"));
    }

    @Test
    void signupHashesThePasswordWithBcrypt() throws Exception {
        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrfToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson("alice", "Alice Example", PASSWORD)))
                .andExpect(status().isCreated());

        User user = users.findByUsername("alice").orElseThrow();
        assertThat(user.getPasswordHash())
                .startsWith("$2")
                .isNotEqualTo(PASSWORD);
        assertThat(passwordEncoder.matches(PASSWORD, user.getPasswordHash())).isTrue();
    }

    @Test
    void signupRejectsADuplicateUsernameCaseInsensitively() throws Exception {
        Cookie csrf = csrfToken();
        signUp("alice", "Alice Example", PASSWORD, csrf);

        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson(" ALICE ", "Another Alice", PASSWORD)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.code").value("USERNAME_TAKEN"))
                .andExpect(jsonPath("$.message").isString());

        assertThat(users.count()).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(strings = { "", "   ", "ab", "bad-name", "bad name", "äbc" })
    void signupRejectsAnInvalidUsername(String username) throws Exception {
        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrfToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson(username, "Alice Example", PASSWORD)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(users.count()).isZero();
    }

    @Test
    void signupRejectsAUsernameLongerThanThirtyCharacters() throws Exception {
        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrfToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson("a".repeat(31), "Alice Example", PASSWORD)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @ParameterizedTest
    @ValueSource(strings = { "", "   " })
    void signupRejectsABlankDisplayName(String displayName) throws Exception {
        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrfToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson("alice", displayName, PASSWORD)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void signupRejectsADisplayNameLongerThanSixtyCharacters() throws Exception {
        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrfToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson("alice", "a".repeat(61), PASSWORD)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void signupRejectsPasswordsShorterThanEightOrLongerThanSeventyTwoCharacters() throws Exception {
        Cookie csrf = csrfToken();

        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson("alice", "Alice Example", "a".repeat(7))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson("alice", "Alice Example", "a".repeat(73))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(users.count()).isZero();
    }

    @Test
    void signupRejectsMissingFields() throws Exception {
        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrfToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(users.count()).isZero();
    }

    @Test
    void signupAcceptsBoundaryLengths() throws Exception {
        Cookie csrf = csrfToken();

        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson("abc", "A", "a".repeat(8))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("abc"))
                .andExpect(jsonPath("$.displayName").value("A"));

        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson("a".repeat(30), "d".repeat(60), "p".repeat(72))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("a".repeat(30)))
                .andExpect(jsonPath("$.displayName").value("d".repeat(60)));
    }

    @Test
    void signupRejectsAPasswordOver72Utf8Bytes() throws Exception {
        String multibytePassword = "\uD83D\uDE00".repeat(20);

        mockMvc.perform(withCsrf(post("/api/auth/signup"), csrfToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson("alice", "Alice Example", multibytePassword)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").isString());

        assertThat(users.count()).isZero();
    }

    @Test
    void loginWithValidCredentialsReturnsUserResponseAndStartsASession() throws Exception {
        Cookie csrf = csrfToken();
        signUp("alice", "Alice Example", PASSWORD, csrf);

        MvcResult result = mockMvc.perform(withCsrf(post("/api/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("  ALICE  ", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alice"))
                .andExpect(jsonPath("$.displayName").value("Alice Example"))
                .andExpect(jsonPath("$.avatarUrl").value(nullValue()))
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.avatarKey").doesNotExist())
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain(PASSWORD, "passwordHash");

        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
        assertThat(session).isNotNull();

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alice"));
    }

    @Test
    void loginChangesAnExistingSessionIdToPreventSessionFixation() throws Exception {
        Cookie csrf = csrfToken();
        signUp("alice", "Alice Example", PASSWORD, csrf);
        MockHttpSession existing = new MockHttpSession();
        String oldId = existing.getId();

        MvcResult login = mockMvc.perform(withCsrf(post("/api/auth/login"), csrf)
                        .session(existing)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("alice", PASSWORD)))
                .andExpect(status().isOk())
                .andReturn();

        MockHttpSession after = (MockHttpSession) login.getRequest().getSession(false);
        assertThat(after).isNotNull();
        assertThat(after.getId()).isNotEqualTo(oldId);
    }

    @Test
    void meWithASessionForAMissingUserReturnsUnauthenticated() throws Exception {
        MockHttpSession stale = new MockHttpSession();
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(new UsernamePasswordAuthenticationToken(9999L, null, List.of()));
        stale.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, context);

        mockMvc.perform(get("/api/auth/me").session(stale))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
                .andExpect(jsonPath("$.message").isString());
    }

    @Test
    void loginWithWrongPasswordOrUnknownUsernameReturnsTheSameInvalidCredentialsError() throws Exception {
        Cookie csrf = csrfToken();
        signUp("alice", "Alice Example", PASSWORD, csrf);

        MvcResult wrongPassword = mockMvc.perform(withCsrf(post("/api/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("alice", "wrong password")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
                .andReturn();

        MvcResult unknownUser = mockMvc.perform(withCsrf(post("/api/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("nobody", PASSWORD)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
                .andReturn();

        assertThat(messageOf(unknownUser)).isEqualTo(messageOf(wrongPassword));
        assertThat(wrongPassword.getRequest().getSession(false)).isNull();
        assertThat(unknownUser.getRequest().getSession(false)).isNull();
    }

    @Test
    void signupWithoutCsrfTokenReturnsTheStandardForbiddenErrorShape() throws Exception {
        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson("alice", "Alice Example", PASSWORD)))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.message").isString())
                .andExpect(jsonPath("$.columnId").doesNotExist())
                .andExpect(jsonPath("$.limit").doesNotExist())
                .andExpect(jsonPath("$.count").doesNotExist());

        assertThat(users.count()).isZero();
    }

    @Test
    void loginWithoutCsrfTokenReturnsTheStandardForbiddenErrorShape() throws Exception {
        Cookie csrf = csrfToken();
        signUp("alice", "Alice Example", PASSWORD, csrf);

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("alice", PASSWORD)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.message").isString());
    }

    @Test
    void csrfEndpointSetsTheXsrfTokenCookie() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isNoContent())
                .andReturn();

        Cookie cookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertThat(cookie).isNotNull();
        assertThat(cookie.getValue()).isNotBlank();
        assertThat(cookie.isHttpOnly()).isFalse();
    }

    @Test
    void logoutInvalidatesTheSessionAndClearsTheSessionCookie() throws Exception {
        Cookie csrf = csrfToken();
        MvcResult signup = signUp("alice", "Alice Example", PASSWORD, csrf);
        MockHttpSession session = (MockHttpSession) signup.getRequest().getSession(false);
        assertThat(session).isNotNull();

        MvcResult logout = mockMvc.perform(withCsrf(post("/api/auth/logout"), csrf).session(session))
                .andExpect(status().isNoContent())
                .andReturn();

        assertThat(session.isInvalid()).isTrue();
        assertThat(logout.getResponse().getHeaders("Set-Cookie"))
                .anySatisfy(header -> {
                    assertThat(header).startsWith("JSESSIONID=;");
                    assertThat(header).contains("Max-Age=0");
                });

        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
                .andExpect(jsonPath("$.message").isString());
    }

    @Test
    void logoutWithoutCsrfTokenIsRejectedAndLeavesTheSessionAlive() throws Exception {
        Cookie csrf = csrfToken();
        MvcResult signup = signUp("alice", "Alice Example", PASSWORD, csrf);
        MockHttpSession session = (MockHttpSession) signup.getRequest().getSession(false);

        mockMvc.perform(post("/api/auth/logout").session(session))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.message").isString());

        assertThat(session.isInvalid()).isFalse();
        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alice"));
    }

    @Test
    void logoutWithoutASessionReturnsUnauthenticated() throws Exception {
        mockMvc.perform(withCsrf(post("/api/auth/logout"), csrfToken()))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
                .andExpect(jsonPath("$.message").isString())
                .andExpect(jsonPath("$.columnId").doesNotExist())
                .andExpect(jsonPath("$.limit").doesNotExist())
                .andExpect(jsonPath("$.count").doesNotExist());
    }

    @Test
    void meWithoutASessionReturnsTheStandardUnauthenticatedErrorShape() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
                .andExpect(jsonPath("$.message").isString())
                .andExpect(jsonPath("$.columnId").doesNotExist())
                .andExpect(jsonPath("$.limit").doesNotExist())
                .andExpect(jsonPath("$.count").doesNotExist());
    }

    private Cookie csrfToken() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isNoContent())
                .andReturn();
        Cookie cookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertThat(cookie).isNotNull();
        return cookie;
    }

    private MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder builder, Cookie csrf) {
        return builder.cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue());
    }

    private MvcResult signUp(String username, String displayName, String password, Cookie csrf)
            throws Exception {
        return mockMvc.perform(withCsrf(post("/api/auth/signup"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupJson(username, displayName, password)))
                .andExpect(status().isCreated())
                .andReturn();
    }

    private String messageOf(MvcResult result) throws Exception {
        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        return body.get("message").asString();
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
}
