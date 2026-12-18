package com.example.kanban.board;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BoardEditDeleteApiTest {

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
        owner = new AuthTestSupport(mockMvc, objectMapper).signUp("owner");
        api = new MockMvcBoardApi(mockMvc, objectMapper, jdbc, owner);
    }

    @Test
    void renameTrimsTheNameAndReturnsTheUpdatedBoard() throws Exception {
        BoardFixture board = api.createBoard("Old name");

        api.patchBoard(board.id(), """
                {"name":"  New name  "}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(board.id()))
                .andExpect(jsonPath("$.name").value("New name"))
                .andExpect(jsonPath("$.sortMode").value("custom"))
                .andExpect(jsonPath("$.role").value("owner"))
                .andExpect(jsonPath("$.owner.id").value(owner.userId()))
                .andExpect(jsonPath("$.owner.username").value("owner"))
                .andExpect(jsonPath("$.columns.length()").value(3));

        assertThat(api.boardName(board.id())).isEqualTo("New name");
        mockMvc.perform(owner.authorize(get("/api/boards/{id}", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("New name"));
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void renameKeepsTheColumnsCardsAndPositionsUntouched() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        api.createCard(toDo, "First");
        api.createCard(toDo, "Second");

        api.patchBoard(board.id(), """
                {"name":"Renamed"}""")
                .andExpect(status().isOk());

        assertThat(api.columnCountOnBoard(board.id())).isEqualTo(3);
        assertThat(api.titlesInColumn(toDo)).containsExactly("First", "Second");
        assertThat(api.positionsInColumn(toDo)).containsExactly(0, 1);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void renameRejectsABlankNameAndKeepsTheOldOne() throws Exception {
        BoardFixture board = api.createBoard("Original");

        api.patchBoard(board.id(), """
                {"name":"   "}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.boardName(board.id())).isEqualTo("Original");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void renameRejectsAMissingNameAndKeepsTheOldOne() throws Exception {
        BoardFixture board = api.createBoard("Original");

        api.patchBoard(board.id(), "{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.boardName(board.id())).isEqualTo("Original");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void renameRejectsANameLongerThanSixtyCharacters() throws Exception {
        BoardFixture board = api.createBoard("Original");
        String name = "a".repeat(61);

        api.patchBoard(board.id(), "{\"name\":\"" + name + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").value("name must be between 1 and 60 characters"));

        assertThat(api.boardName(board.id())).isEqualTo("Original");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void renameAcceptsANameOfExactlySixtyCharacters() throws Exception {
        BoardFixture board = api.createBoard("Original");
        String name = "a".repeat(60);

        api.patchBoard(board.id(), "{\"name\":\"" + name + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value(name));

        assertThat(api.boardName(board.id())).isEqualTo(name);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void renamingAnUnknownBoardReturns404() throws Exception {
        api.patchBoard(999_999L, """
                {"name":"Renamed"}""")
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Board 999999 not found"}""",
                        JsonCompareMode.STRICT));
    }

    @Test
    void deleteRemovesTheBoardItsColumnsAndItsCards() throws Exception {
        BoardFixture board = api.createBoard("Doomed");
        api.createCard(board.columnId("To Do"), "First");
        api.createCard(board.columnId("In Progress"), "Second");
        api.createCard(board.columnId("Done"), "Third");

        api.deleteBoard(board.id())
                .andExpect(status().isNoContent());

        mockMvc.perform(owner.authorize(get("/api/boards/{id}", board.id())))
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Board %d not found"}"""
                        .formatted(board.id()),
                        JsonCompareMode.STRICT));
        mockMvc.perform(owner.authorize(get("/api/boards")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        assertThat(api.boardCount()).isZero();
        assertThat(jdbc.queryForObject("select count(*) from board_columns", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from cards", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from board_members", Integer.class)).isZero();
    }

    @Test
    void deleteLeavesOtherBoardsAndTheirCardsUntouched() throws Exception {
        BoardFixture doomed = api.createBoard("Doomed");
        api.createCard(doomed.columnId("To Do"), "Goes away");
        BoardFixture survivor = api.createBoard("Survivor");
        long toDo = survivor.columnId("To Do");
        api.createCard(toDo, "First");
        api.createCard(toDo, "Second");

        api.deleteBoard(doomed.id())
                .andExpect(status().isNoContent());

        assertThat(api.boardName(survivor.id())).isEqualTo("Survivor");
        assertThat(api.columnCountOnBoard(survivor.id())).isEqualTo(3);
        assertThat(api.titlesInColumn(toDo)).containsExactly("First", "Second");
        assertThat(api.positionsInColumn(toDo)).containsExactly(0, 1);
        InvariantAssertions.assertInvariants(jdbc, survivor.id());
    }

    @Test
    void deletingAnUnknownBoardReturns404() throws Exception {
        api.deleteBoard(999_999L)
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Board 999999 not found"}""",
                        JsonCompareMode.STRICT));
    }
}
