package com.example.kanban.support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Drives the board API through MockMvc for the API-level tests, and reads the
 * resulting rows through JDBC so assertions do not depend on the code under
 * test. The fixture helpers exist so each test states its scenario, not its
 * plumbing; {@link BoardApi} is the same idea over real HTTP for the races.
 */
public final class MockMvcBoardApi {

    private final MockMvc mockMvc;

    private final ObjectMapper objectMapper;

    private final JdbcTemplate jdbc;

    private final AuthTestSupport.AuthSession session;

    public MockMvcBoardApi(MockMvc mockMvc, ObjectMapper objectMapper, JdbcTemplate jdbc) {
        this(mockMvc, objectMapper, jdbc, null);
    }

    /** Drives the API as an authenticated user, applying the session and CSRF to every request. */
    public MockMvcBoardApi(
            MockMvc mockMvc,
            ObjectMapper objectMapper,
            JdbcTemplate jdbc,
            AuthTestSupport.AuthSession session) {
        this.mockMvc = mockMvc;
        this.objectMapper = objectMapper;
        this.jdbc = jdbc;
        this.session = session;
    }

    /** Creates a board and returns it with its columns keyed by name. */
    public BoardFixture createBoard(String name) throws Exception {
        String body = mockMvc.perform(authorize(post("/api/boards"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\"}"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        JsonNode node = objectMapper.readTree(body);
        Map<String, Long> columns = new LinkedHashMap<>();
        node.get("columns").forEach(column ->
                columns.put(column.get("name").asString(), column.get("id").asLong()));
        return new BoardFixture(node.get("id").asLong(), columns);
    }

    /** Creates a medium-priority card and returns its id. */
    public long createCard(long columnId, String title) throws Exception {
        String body = postCard(columnId, "{\"title\":\"" + title + "\",\"priority\":\"medium\"}")
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(body).get("id").asLong();
    }

    public ResultActions postCard(long columnId, String json) throws Exception {
        return mockMvc.perform(authorize(post("/api/columns/{columnId}/cards", columnId))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    public ResultActions move(long cardId, String json) throws Exception {
        return mockMvc.perform(authorize(post("/api/cards/{id}/move", cardId))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    public ResultActions patchCard(long cardId, String json) throws Exception {
        return mockMvc.perform(authorize(patch("/api/cards/{id}", cardId))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    public ResultActions deleteCard(long cardId) throws Exception {
        return mockMvc.perform(authorize(delete("/api/cards/{id}", cardId)));
    }

    public ResultActions patchBoard(long boardId, String json) throws Exception {
        return mockMvc.perform(authorize(patch("/api/boards/{id}", boardId))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    public ResultActions deleteBoard(long boardId) throws Exception {
        return mockMvc.perform(authorize(delete("/api/boards/{id}", boardId)));
    }

    public ResultActions postColumn(long boardId, String json) throws Exception {
        return mockMvc.perform(authorize(post("/api/boards/{boardId}/columns", boardId))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    public ResultActions patchColumn(long columnId, String json) throws Exception {
        return mockMvc.perform(authorize(patch("/api/columns/{id}", columnId))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    public ResultActions deleteColumn(long columnId) throws Exception {
        return mockMvc.perform(authorize(delete("/api/columns/{id}", columnId)));
    }

    private MockHttpServletRequestBuilder authorize(MockHttpServletRequestBuilder builder) {
        return session == null ? builder : session.authorize(builder);
    }

    public long columnIdByName(long boardId, String name) {
        return jdbc.queryForObject(
                "select id from board_columns where board_id = ? and name = ?",
                Long.class,
                boardId,
                name);
    }

    public int columnCountOnBoard(long boardId) {
        return jdbc.queryForObject(
                "select count(*) from board_columns where board_id = ?", Integer.class, boardId);
    }

    public int cardCount(long columnId) {
        return jdbc.queryForObject(
                "select count(*) from cards where column_id = ?", Integer.class, columnId);
    }

    public List<String> titlesInColumn(long columnId) {
        return jdbc.queryForList(
                "select title from cards where column_id = ? order by position",
                String.class,
                columnId);
    }

    public List<Integer> positionsInColumn(long columnId) {
        return jdbc.queryForList(
                "select position from cards where column_id = ? order by position",
                Integer.class,
                columnId);
    }

    public int positionOf(long cardId) {
        return jdbc.queryForObject("select position from cards where id = ?", Integer.class, cardId);
    }

    public int wipLimitInColumn(long columnId) {
        return jdbc.queryForObject(
                "select wip_limit from board_columns where id = ?", Integer.class, columnId);
    }

    public String columnName(long columnId) {
        return jdbc.queryForObject(
                "select name from board_columns where id = ?", String.class, columnId);
    }

    public String boardName(long boardId) {
        return jdbc.queryForObject("select name from boards where id = ?", String.class, boardId);
    }

    public int boardCount() {
        return jdbc.queryForObject("select count(*) from boards", Integer.class);
    }

    public record BoardFixture(long id, Map<String, Long> columnIds) {

        public long columnId(String name) {
            Long id = columnIds.get(name);
            assertThat(id).as("board has a column named '%s'", name).isNotNull();
            return id;
        }
    }
}
