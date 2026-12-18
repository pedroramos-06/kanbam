package com.example.kanban.card;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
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
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

/**
 * SORT-5 and SORT-6: while a board is in {@code date} or {@code priority} mode,
 * a same-column reorder is refused, and a cross-column move ignores any
 * {@code targetIndex} and lands at the bottom of the target's custom order.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SortedMoveApiTest {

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

    @ParameterizedTest
    @ValueSource(strings = {"date", "priority"})
    void aSameColumnReorderInASortedModeIsRefusedAndChangesNothing(String sortMode) throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "X");
        api.createCard(inProgress, "Y");
        long z = api.createCard(inProgress, "Z");
        setSortMode(board.id(), sortMode);

        api.move(z, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":0}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.code").value("REORDER_NOT_ALLOWED_WHILE_SORTED"));

        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "Y", "Z");
        assertThat(api.positionsInColumn(inProgress)).containsExactly(0, 1, 2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @ParameterizedTest
    @ValueSource(strings = {"date", "priority"})
    void aCrossColumnMoveInASortedModeLandsAtTheBottomAndIgnoresTargetIndex(String sortMode)
            throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "X");
        api.createCard(inProgress, "Y");
        long mover = api.createCard(toDo, "Mover");
        api.createCard(toDo, "Stays");
        setSortMode(board.id(), sortMode);

        api.move(mover, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":0}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sortMode").value(sortMode));

        assertThat(api.cardCount(inProgress)).isEqualTo(3);
        assertThat(api.titlesInColumn(toDo)).containsExactly("Stays");
        assertThat(api.positionsInColumn(toDo)).containsExactly(0);
        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "Y", "Mover");
        assertThat(api.positionsInColumn(inProgress)).containsExactly(0, 1, 2);
        assertThat(api.positionOf(mover)).isEqualTo(2);
        InvariantAssertions.assertInvariants(jdbc, board.id());

        setSortMode(board.id(), "custom");
        mockMvc.perform(owner.authorize(get("/api/boards/{id}", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sortMode").value("custom"))
                .andExpect(jsonPath("$.columns[1].cards[*].title")
                        .value(contains("X", "Y", "Mover")))
                .andExpect(jsonPath("$.columns[1].cards[*].position")
                        .value(contains(0, 1, 2)));
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @ParameterizedTest
    @ValueSource(strings = {"date", "priority"})
    void aCrossColumnMoveIntoAFullTargetInASortedModeIsRefused(String sortMode) throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long mover = api.createCard(toDo, "Mover");
        api.createCard(inProgress, "X");
        api.createCard(inProgress, "Y");
        api.createCard(inProgress, "Z");
        setSortMode(board.id(), sortMode);

        api.move(mover, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":0}")
                .andExpect(status().isConflict())
                .andExpect(content().json("""
                        {"status":409,"code":"WIP_LIMIT_EXCEEDED","message":"Column 'In Progress' is full (3/3).",
                         "columnId":%d,"limit":3,"count":3}""".formatted(inProgress),
                        JsonCompareMode.STRICT));

        assertThat(api.titlesInColumn(toDo)).containsExactly("Mover");
        assertThat(api.positionOf(mover)).isZero();
        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "Y", "Z");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @ParameterizedTest
    @ValueSource(strings = {"99", "-1", ""})
    void anOutOfRangeOrMissingTargetIndexIsIgnoredOnACrossColumnMoveInASortedMode(String targetIndex)
            throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "X");
        long mover = api.createCard(toDo, "Mover");
        setSortMode(board.id(), "priority");

        String indexField = targetIndex.isEmpty() ? "" : ",\"targetIndex\":" + targetIndex;
        api.move(mover, "{\"targetColumnId\":" + inProgress + indexField + "}")
                .andExpect(status().isOk());

        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "Mover");
        assertThat(api.positionsInColumn(inProgress)).containsExactly(0, 1);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    private void setSortMode(long boardId, String sortMode) throws Exception {
        api.patchBoard(boardId, "{\"sortMode\":\"" + sortMode + "\"}")
                .andExpect(status().isOk());
    }
}
