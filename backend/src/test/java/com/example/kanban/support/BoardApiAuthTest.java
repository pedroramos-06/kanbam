package com.example.kanban.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.kanban.support.BoardApi.Board;
import com.example.kanban.support.BoardApi.Outcome;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class BoardApiAuthTest {

    @LocalServerPort
    private int port;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    private BoardApi api;

    @BeforeEach
    void setUp() {
        api = new BoardApi(port, objectMapper, jdbc);
        api.clearBoards();
        jdbc.update("delete from users");
    }

    @Test
    void signUpFetchesCsrfStoresCookiesAndAuthenticatesRequests() throws Exception {
        Outcome signup = api.signUp("owner", "Owner Example", AuthTestSupport.DEFAULT_PASSWORD);

        assertThat(signup.status()).isEqualTo(201);
        assertThat(api.cookies()).containsKeys("JSESSIONID", "XSRF-TOKEN");
        assertThat(api.cookies().get("XSRF-TOKEN")).isNotBlank();

        Outcome me = api.get("/api/auth/me");
        assertThat(me.status()).isEqualTo(200);
        JsonNode user = api.json(me);
        assertThat(user.get("username").asString()).isEqualTo("owner");
        assertThat(user.get("displayName").asString()).isEqualTo("Owner Example");

        Board board = api.createBoard("Real http board");
        assertThat(api.boardCount()).isEqualTo(1);
        assertThat(board.columnId("To Do")).isPositive();
    }

    @Test
    void loginStartsASessionForAnExistingUser() throws Exception {
        api.signUp("alice", "Alice Example", AuthTestSupport.DEFAULT_PASSWORD);

        BoardApi secondClient = new BoardApi(port, objectMapper, jdbc);
        Outcome wrongPassword = secondClient.post(
                "/api/auth/login", "{\"username\":\"alice\",\"password\":\"wrong password\"}");
        assertThat(wrongPassword.status()).isEqualTo(401);
        assertThat(secondClient.json(wrongPassword).get("code").asString())
                .isEqualTo("INVALID_CREDENTIALS");

        Outcome login = secondClient.login("alice", AuthTestSupport.DEFAULT_PASSWORD);
        assertThat(login.status()).isEqualTo(200);

        Outcome me = secondClient.get("/api/auth/me");
        assertThat(me.status()).isEqualTo(200);
        assertThat(secondClient.json(me).get("username").asString()).isEqualTo("alice");
    }

    @Test
    void aClientWithoutASessionIsRejectedByTheRealFilterChain() throws Exception {
        Outcome me = api.get("/api/auth/me");

        assertThat(me.status()).isEqualTo(401);
        assertThat(api.json(me).get("code").asString()).isEqualTo("UNAUTHENTICATED");
    }
}
