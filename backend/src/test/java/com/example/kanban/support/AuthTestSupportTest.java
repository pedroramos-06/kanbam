package com.example.kanban.support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.support.AuthTestSupport.AuthSession;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthTestSupportTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbc;

    private AuthTestSupport auth;

    @BeforeEach
    void setUp() {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        auth = new AuthTestSupport(mockMvc, objectMapper);
    }

    @Test
    void signUpCreatesAUserThroughTheRealApiAndReturnsAUsableSession() throws Exception {
        AuthSession alice = auth.signUp("alice", "Alice Example", AuthTestSupport.DEFAULT_PASSWORD);

        assertThat(alice.userId()).isPositive();
        assertThat(alice.username()).isEqualTo("alice");
        assertThat(alice.displayName()).isEqualTo("Alice Example");
        assertThat(alice.session()).isNotNull();
        assertThat(alice.csrf().getValue()).isNotBlank();

        mockMvc.perform(alice.authorize(get("/api/auth/me")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alice"))
                .andExpect(jsonPath("$.displayName").value("Alice Example"));
    }

    @Test
    void authorizeWithCsrfAppliesSessionAndCsrfSoProtectedMutationsSucceed() throws Exception {
        AuthSession alice = auth.signUp("alice");

        MvcResult withoutCsrf = mockMvc.perform(post("/api/auth/logout").session(alice.session()))
                .andExpect(status().isForbidden())
                .andReturn();
        auth.assertForbidden(withoutCsrf);

        mockMvc.perform(alice.authorizeWithCsrf(post("/api/auth/logout")))
                .andExpect(status().isNoContent());
        assertThat(alice.session().isInvalid()).isTrue();
    }

    @Test
    void authenticatedWithCsrfPostProcessorAppliesSessionAndCsrf() throws Exception {
        AuthSession alice = auth.signUp("alice");

        mockMvc.perform(post("/api/auth/logout").with(alice.authenticatedWithCsrf()))
                .andExpect(status().isNoContent());
    }

    @Test
    void loginStartsASessionForAnExistingUser() throws Exception {
        auth.signUp("alice", "Alice Example", AuthTestSupport.DEFAULT_PASSWORD);
        AuthSession loggedIn = auth.login("alice", AuthTestSupport.DEFAULT_PASSWORD);

        assertThat(loggedIn.username()).isEqualTo("alice");
        mockMvc.perform(loggedIn.authorize(get("/api/auth/me")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alice"));
    }

    @Test
    void assertUnauthenticatedAcceptsTheStandard401Shape() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andReturn();

        auth.assertUnauthenticated(result);
    }

    @Test
    void mockMvcBoardApiWithSessionCreatesBoardsThroughTheHelper() throws Exception {
        AuthSession alice = auth.signUp("alice");
        MockMvcBoardApi api = new MockMvcBoardApi(mockMvc, objectMapper, jdbc, alice);

        MockMvcBoardApi.BoardFixture board = api.createBoard("Owned");

        assertThat(jdbc.queryForObject(
                        "select count(*) from boards where id = ?", Integer.class, board.id()))
                .isEqualTo(1);
    }
}
