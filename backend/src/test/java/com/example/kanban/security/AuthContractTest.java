package com.example.kanban.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.support.AuthTestSupport;
import com.example.kanban.support.AuthTestSupport.AuthSession;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * ID-5: every V1 board, column and card endpoint requires an authenticated
 * session, returns the standard 401 shape without one, and still works with
 * one. Also proves CSRF covers V1 mutations and unknown /api paths follow the
 * same authentication boundary.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthContractTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbc;

    private AuthTestSupport auth;

    private AuthSession owner;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        auth = new AuthTestSupport(mockMvc, objectMapper);
        owner = auth.signUp("owner", "Owner Example");
    }

    static Stream<Endpoint> v1Endpoints() {
        return Stream.of(
                new Endpoint(HttpMethod.GET, "/api/boards", null),
                new Endpoint(HttpMethod.POST, "/api/boards", "{\"name\":\"Board\"}"),
                new Endpoint(HttpMethod.GET, "/api/boards/1", null),
                new Endpoint(HttpMethod.PATCH, "/api/boards/1", "{\"name\":\"Renamed\"}"),
                new Endpoint(HttpMethod.DELETE, "/api/boards/1", null),
                new Endpoint(HttpMethod.POST, "/api/boards/1/columns",
                        "{\"name\":\"Extra\",\"wipLimit\":2}"),
                new Endpoint(HttpMethod.PATCH, "/api/columns/1",
                        "{\"name\":\"Renamed\",\"wipLimit\":2}"),
                new Endpoint(HttpMethod.DELETE, "/api/columns/1", null),
                new Endpoint(HttpMethod.POST, "/api/columns/1/cards",
                        "{\"title\":\"Card\",\"priority\":\"medium\"}"),
                new Endpoint(HttpMethod.POST, "/api/cards/1/move", "{\"targetColumnId\":1}"),
                new Endpoint(HttpMethod.PATCH, "/api/cards/1",
                        "{\"title\":\"Card\",\"priority\":\"medium\"}"),
                new Endpoint(HttpMethod.DELETE, "/api/cards/1", null));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("v1Endpoints")
    void unauthenticatedV1EndpointReturns401Unauthenticated(Endpoint endpoint) throws Exception {
        MockHttpServletRequestBuilder builder =
                auth.withCsrf(request(endpoint.method(), endpoint.path()), owner.csrf());
        if (endpoint.body() != null) {
            builder.contentType(MediaType.APPLICATION_JSON).content(endpoint.body());
        }

        MvcResult result = mockMvc.perform(builder).andReturn();

        auth.assertUnauthenticated(result);
    }

    @Test
    void authenticatedRequestsSucceedForEveryV1Endpoint() throws Exception {
        JsonNode board = json(mockMvc.perform(owner.authorizeWithCsrf(post("/api/boards"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Contract board\"}"))
                .andExpect(status().isCreated())
                .andReturn());
        long boardId = board.get("id").asLong();
        long toDoId = board.get("columns").get(0).get("id").asLong();
        long doneId = board.get("columns").get(2).get("id").asLong();

        mockMvc.perform(owner.authorize(get("/api/boards")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
        mockMvc.perform(owner.authorize(get("/api/boards/{id}", boardId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Contract board"));
        mockMvc.perform(owner.authorizeWithCsrf(patch("/api/boards/{id}", boardId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Renamed board\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Renamed board"));

        JsonNode column = json(mockMvc.perform(owner.authorizeWithCsrf(
                        post("/api/boards/{id}/columns", boardId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Extra\",\"wipLimit\":2}"))
                .andExpect(status().isCreated())
                .andReturn());
        long columnId = column.get("id").asLong();

        mockMvc.perform(owner.authorizeWithCsrf(patch("/api/columns/{id}", columnId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Extra renamed\",\"wipLimit\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Extra renamed"));
        mockMvc.perform(owner.authorizeWithCsrf(delete("/api/columns/{id}", columnId)))
                .andExpect(status().isNoContent());

        JsonNode card = json(mockMvc.perform(owner.authorizeWithCsrf(
                        post("/api/columns/{id}/cards", toDoId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Card\",\"priority\":\"medium\"}"))
                .andExpect(status().isCreated())
                .andReturn());
        long cardId = card.get("id").asLong();

        mockMvc.perform(owner.authorizeWithCsrf(patch("/api/cards/{id}", cardId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Card renamed\",\"priority\":\"high\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Card renamed"));
        mockMvc.perform(owner.authorizeWithCsrf(post("/api/cards/{id}/move", cardId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetColumnId\":" + doneId + "}"))
                .andExpect(status().isOk());
        mockMvc.perform(owner.authorizeWithCsrf(delete("/api/cards/{id}", cardId)))
                .andExpect(status().isNoContent());
        mockMvc.perform(owner.authorizeWithCsrf(delete("/api/boards/{id}", boardId)))
                .andExpect(status().isNoContent());
    }

    @Test
    void unknownApiPathWithoutASessionReturns401Unauthenticated() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/does-not-exist")).andReturn();

        auth.assertUnauthenticated(result);
    }

    @Test
    void unknownApiPathWithASessionReturns404NotFoundInTheStandardShape() throws Exception {
        mockMvc.perform(owner.authorize(get("/api/does-not-exist")))
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Resource not found"}""",
                        JsonCompareMode.STRICT));
    }

    @Test
    void authenticatedV1MutationWithoutCsrfTokenReturns403ForbiddenAndChangesNothing() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/boards")
                        .session(owner.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Blocked\"}"))
                .andReturn();

        auth.assertForbidden(result);
        assertThat(jdbc.queryForObject("select count(*) from boards", Integer.class)).isZero();
    }

    private JsonNode json(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    private record Endpoint(HttpMethod method, String path, String body) {

        @Override
        public String toString() {
            return method + " " + path;
        }
    }
}
