package com.example.kanban.board;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.support.AuthTestSupport;
import com.example.kanban.support.AuthTestSupport.AuthSession;
import com.example.kanban.support.InvariantAssertions;
import com.example.kanban.support.MockMvcBoardApi;
import com.example.kanban.support.MockMvcBoardApi.BoardFixture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

/**
 * SORT-1 to SORT-4: the sort mode is stored per board, the server returns each
 * column's cards already in view order, and sorting never changes the custom
 * {@code position} stored for a card.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SortModeApiTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    private AuthSession owner;

    private MockMvcBoardApi api;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        owner = new AuthTestSupport(mockMvc, objectMapper, jdbc).signUp("owner");
        api = new MockMvcBoardApi(mockMvc, objectMapper, jdbc, owner);
    }

    @Test
    void patchStoresTheSortModeAndEveryReadReturnsIt() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.patchBoard(board.id(), """
                {"name":"Sprint","sortMode":"priority"}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sortMode").value("priority"));

        assertThat(storedSortMode(board.id())).isEqualTo("priority");
        mockMvc.perform(owner.authorize(get("/api/boards/{id}", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sortMode").value("priority"));
        mockMvc.perform(owner.authorize(get("/api/boards")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].sortMode").value("priority"));
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void anInvalidSortModeReturns400AndKeepsTheStoredMode() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.patchBoard(board.id(), """
                {"name":"Sprint","sortMode":"sideways"}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(storedSortMode(board.id())).isEqualTo("custom");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void aNumericSortModeReturns400AndKeepsTheStoredMode() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.patchBoard(board.id(), """
                {"sortMode":1}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(storedSortMode(board.id())).isEqualTo("custom");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void anExplicitNullSortModeLeavesItAlone() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        setSortMode(board.id(), "priority");

        api.patchBoard(board.id(), """
                {"name":"Renamed","sortMode":null}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Renamed"))
                .andExpect(jsonPath("$.sortMode").value("priority"));

        assertThat(storedSortMode(board.id())).isEqualTo("priority");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void anEmptyPatchReturns400() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.patchBoard(board.id(), "{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(storedSortMode(board.id())).isEqualTo("custom");
        assertThat(api.boardName(board.id())).isEqualTo("Sprint");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void aRenameOnlyPatchKeepsTheStoredSortMode() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        setSortMode(board.id(), "priority");

        api.patchBoard(board.id(), """
                {"name":"Renamed"}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Renamed"))
                .andExpect(jsonPath("$.sortMode").value("priority"));

        assertThat(api.boardName(board.id())).isEqualTo("Renamed");
        assertThat(storedSortMode(board.id())).isEqualTo("priority");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void aSortOnlyPatchKeepsTheName() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.patchBoard(board.id(), """
                {"sortMode":"date"}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Sprint"))
                .andExpect(jsonPath("$.sortMode").value("date"));

        assertThat(api.boardName(board.id())).isEqualTo("Sprint");
        assertThat(storedSortMode(board.id())).isEqualTo("date");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void eachBoardKeepsItsOwnSortMode() throws Exception {
        BoardFixture first = api.createBoard("First");
        BoardFixture second = api.createBoard("Second");
        long firstColumn = first.columnId("To Do");
        long secondColumn = second.columnId("To Do");
        createCard(firstColumn, "first later", "2026-12-20", "low");
        createCard(firstColumn, "first earlier", "2026-12-10", "urgent");
        createCard(secondColumn, "second low", null, "low");
        createCard(secondColumn, "second urgent", null, "urgent");
        setSortMode(first.id(), "date");
        setSortMode(second.id(), "priority");

        assertThat(storedSortMode(first.id())).isEqualTo("date");
        assertThat(storedSortMode(second.id())).isEqualTo("priority");
        mockMvc.perform(owner.authorize(get("/api/boards/{id}", first.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sortMode").value("date"))
                .andExpect(jsonPath("$.columns[0].cards[*].title")
                        .value(contains("first earlier", "first later")));
        mockMvc.perform(owner.authorize(get("/api/boards/{id}", second.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sortMode").value("priority"))
                .andExpect(jsonPath("$.columns[0].cards[*].title")
                        .value(contains("second urgent", "second low")));
        InvariantAssertions.assertInvariants(jdbc, first.id());
        InvariantAssertions.assertInvariants(jdbc, second.id());
    }

    @Test
    void dateModeOrdersByDueDateWithNoDateLastAndTiesByPosition() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long column = board.columnId("To Do");
        createCard(column, "later", "2026-12-20", "low");
        createCard(column, "no date", null, "urgent");
        createCard(column, "earlier", "2026-12-10", "low");
        createCard(column, "tie", "2026-12-10", "high");
        setSortMode(board.id(), "date");

        mockMvc.perform(owner.authorize(get("/api/boards/{id}", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sortMode").value("date"))
                .andExpect(jsonPath("$.columns[0].cards[*].title")
                        .value(contains("earlier", "tie", "later", "no date")))
                .andExpect(jsonPath("$.columns[0].cards[*].position")
                        .value(contains(2, 3, 0, 1)));
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void priorityModeOrdersUrgentToLowWithTiesByPosition() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long column = board.columnId("To Do");
        createCard(column, "low", null, "low");
        createCard(column, "urgent", null, "urgent");
        createCard(column, "medium", null, "medium");
        createCard(column, "high first", null, "high");
        createCard(column, "high second", null, "high");
        setSortMode(board.id(), "priority");

        mockMvc.perform(owner.authorize(get("/api/boards/{id}", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sortMode").value("priority"))
                .andExpect(jsonPath("$.columns[0].cards[*].title")
                        .value(contains("urgent", "high first", "high second", "medium", "low")))
                .andExpect(jsonPath("$.columns[0].cards[*].position")
                        .value(contains(1, 3, 4, 2, 0)));
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void switchingModesRepeatedlyLeavesEveryCustomPositionUnchanged() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long column = board.columnId("To Do");
        createCard(column, "first", "2026-12-20", "low");
        createCard(column, "second", "2026-12-10", "urgent");
        createCard(column, "third", null, "medium");
        createCard(column, "fourth", "2026-12-15", "high");

        setSortMode(board.id(), "date");
        readBoard(board.id());
        setSortMode(board.id(), "priority");
        readBoard(board.id());
        setSortMode(board.id(), "custom");

        assertThat(api.positionsInColumn(column)).containsExactly(0, 1, 2, 3);
        assertThat(api.titlesInColumn(column))
                .containsExactly("first", "second", "third", "fourth");
        mockMvc.perform(owner.authorize(get("/api/boards/{id}", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].cards[*].title")
                        .value(contains("first", "second", "third", "fourth")))
                .andExpect(jsonPath("$.columns[0].cards[*].position")
                        .value(contains(0, 1, 2, 3)));
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    private long createCard(long columnId, String title, String dueDate, String priority)
            throws Exception {
        String due = dueDate == null ? "null" : "\"" + dueDate + "\"";
        String body = api.postCard(columnId,
                        "{\"title\":\"" + title + "\",\"dueDate\":" + due
                                + ",\"priority\":\"" + priority + "\"}")
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(body).get("id").asLong();
    }

    private void setSortMode(long boardId, String sortMode) throws Exception {
        api.patchBoard(boardId, "{\"name\":\"" + api.boardName(boardId)
                        + "\",\"sortMode\":\"" + sortMode + "\"}")
                .andExpect(status().isOk());
    }

    private void readBoard(long boardId) throws Exception {
        mockMvc.perform(owner.authorize(get("/api/boards/{id}", boardId)))
                .andExpect(status().isOk());
    }

    private String storedSortMode(long boardId) {
        return jdbc.queryForObject(
                "select sort_mode from boards where id = ?", String.class, boardId);
    }
}
