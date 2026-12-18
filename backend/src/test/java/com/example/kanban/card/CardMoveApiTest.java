package com.example.kanban.card;

import static org.assertj.core.api.Assertions.assertThat;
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
class CardMoveApiTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    private MockMvcBoardApi api;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        AuthSession owner = new AuthTestSupport(mockMvc, objectMapper, jdbc).signUp("owner");
        api = new MockMvcBoardApi(mockMvc, objectMapper, jdbc, owner);
    }

    @Test
    void moveIntoAColumnWithRoomInsertsAtTargetIndexAndReindexesBothColumns() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        api.createCard(toDo, "A");
        api.createCard(toDo, "B");
        long c = api.createCard(toDo, "C");
        api.createCard(inProgress, "X");
        api.createCard(inProgress, "Y");

        api.move(c, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":1}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(board.id()))
                .andExpect(jsonPath("$.columns[0].name").value("To Do"))
                .andExpect(jsonPath("$.columns[0].cards.length()").value(2))
                .andExpect(jsonPath("$.columns[0].cards[0].title").value("A"))
                .andExpect(jsonPath("$.columns[0].cards[0].position").value(0))
                .andExpect(jsonPath("$.columns[0].cards[1].title").value("B"))
                .andExpect(jsonPath("$.columns[0].cards[1].position").value(1))
                .andExpect(jsonPath("$.columns[1].name").value("In Progress"))
                .andExpect(jsonPath("$.columns[1].cards.length()").value(3))
                .andExpect(jsonPath("$.columns[1].cards[0].title").value("X"))
                .andExpect(jsonPath("$.columns[1].cards[0].position").value(0))
                .andExpect(jsonPath("$.columns[1].cards[1].title").value("C"))
                .andExpect(jsonPath("$.columns[1].cards[1].position").value(1))
                .andExpect(jsonPath("$.columns[1].cards[2].title").value("Y"))
                .andExpect(jsonPath("$.columns[1].cards[2].position").value(2));

        assertThat(api.titlesInColumn(toDo)).containsExactly("A", "B");
        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "C", "Y");
        assertThat(api.cardCount(inProgress)).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveFromAHigherIdColumnToALowerIdColumnReindexesBothColumns() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long done = board.columnId("Done");
        api.createCard(toDo, "X");
        api.createCard(toDo, "Y");
        long a = api.createCard(done, "A");

        api.move(a, "{\"targetColumnId\":" + toDo + ",\"targetIndex\":1}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].cards.length()").value(3))
                .andExpect(jsonPath("$.columns[0].cards[0].title").value("X"))
                .andExpect(jsonPath("$.columns[0].cards[1].title").value("A"))
                .andExpect(jsonPath("$.columns[0].cards[2].title").value("Y"))
                .andExpect(jsonPath("$.columns[2].cards").isEmpty());

        assertThat(api.titlesInColumn(toDo)).containsExactly("X", "A", "Y");
        assertThat(api.titlesInColumn(done)).isEmpty();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void movingACardFromTheMiddleReindexesTheSourceColumn() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        api.createCard(toDo, "A");
        long b = api.createCard(toDo, "B");
        api.createCard(toDo, "C");

        api.move(b, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":0}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].cards.length()").value(2))
                .andExpect(jsonPath("$.columns[0].cards[0].title").value("A"))
                .andExpect(jsonPath("$.columns[0].cards[0].position").value(0))
                .andExpect(jsonPath("$.columns[0].cards[1].title").value("C"))
                .andExpect(jsonPath("$.columns[0].cards[1].position").value(1))
                .andExpect(jsonPath("$.columns[1].cards[0].title").value("B"))
                .andExpect(jsonPath("$.columns[1].cards[0].position").value(0));

        assertThat(api.titlesInColumn(toDo)).containsExactly("A", "C");
        assertThat(api.positionsInColumn(toDo)).containsExactly(0, 1);
        assertThat(api.positionOf(b)).isZero();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveWithoutTargetIndexLandsAtTheBottom() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long card = api.createCard(toDo, "A");
        api.createCard(inProgress, "X");

        api.move(card, "{\"targetColumnId\":" + inProgress + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[1].cards[1].title").value("A"))
                .andExpect(jsonPath("$.columns[1].cards[1].position").value(1));

        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "A");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveIntoAnEmptyColumnLandsAtPositionZero() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long done = board.columnId("Done");
        long a = api.createCard(toDo, "A");
        api.createCard(toDo, "B");

        api.move(a, "{\"targetColumnId\":" + done + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].cards.length()").value(1))
                .andExpect(jsonPath("$.columns[2].cards.length()").value(1))
                .andExpect(jsonPath("$.columns[2].cards[0].title").value("A"))
                .andExpect(jsonPath("$.columns[2].cards[0].position").value(0));

        assertThat(api.titlesInColumn(toDo)).containsExactly("B");
        assertThat(api.titlesInColumn(done)).containsExactly("A");
        assertThat(api.positionsInColumn(done)).containsExactly(0);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void movingIntoAFullColumnIsRefusedAndChangesNothing() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        api.createCard(toDo, "A");
        long b = api.createCard(toDo, "B");
        api.createCard(inProgress, "X");
        api.createCard(inProgress, "Y");
        api.createCard(inProgress, "Z");

        api.move(b, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":0}")
                .andExpect(status().isConflict())
                .andExpect(content().json("""
                        {"status":409,"code":"WIP_LIMIT_EXCEEDED","message":"Column 'In Progress' is full (3/3).",
                         "columnId":%d,"limit":3,"count":3}""".formatted(inProgress),
                        JsonCompareMode.STRICT));

        assertThat(api.titlesInColumn(toDo)).containsExactly("A", "B");
        assertThat(api.positionOf(b)).isEqualTo(1);
        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "Y", "Z");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveRequiresATargetColumn() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long card = api.createCard(toDo, "A");

        api.move(card, "{\"targetColumnId\":null,\"targetIndex\":0}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.titlesInColumn(toDo)).containsExactly("A");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveRejectsATargetIndexAboveTheTargetCount() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long card = api.createCard(toDo, "A");
        api.createCard(inProgress, "X");
        api.createCard(inProgress, "Y");

        api.move(card, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":3}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.titlesInColumn(toDo)).containsExactly("A");
        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "Y");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveRejectsANegativeTargetIndex() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long card = api.createCard(toDo, "A");

        api.move(card, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":-1}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.titlesInColumn(toDo)).containsExactly("A");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveRejectsAnUnknownTargetColumn() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long card = api.createCard(toDo, "A");

        api.move(card, "{\"targetColumnId\":999999}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.titlesInColumn(toDo)).containsExactly("A");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveRejectsACrossBoardMove() throws Exception {
        BoardFixture first = api.createBoard("First");
        BoardFixture second = api.createBoard("Second");
        long card = api.createCard(first.columnId("To Do"), "A");

        api.move(card, "{\"targetColumnId\":" + second.columnId("In Progress") + "}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.titlesInColumn(first.columnId("To Do"))).containsExactly("A");
        assertThat(api.titlesInColumn(second.columnId("In Progress"))).isEmpty();
        InvariantAssertions.assertInvariants(jdbc, first.id());
        InvariantAssertions.assertInvariants(jdbc, second.id());
    }

    @Test
    void moveUnknownCardReturns404() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.move(999_999L, "{\"targetColumnId\":" + board.columnId("In Progress") + "}")
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Card 999999 not found"}""",
                        JsonCompareMode.STRICT));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void extraBodyPropertiesAreIgnoredAndCannotBypassTheLimit() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long a = api.createCard(toDo, "A");
        long b = api.createCard(toDo, "B");
        api.createCard(inProgress, "X");

        api.move(b, "{\"targetColumnId\":" + inProgress
                + ",\"targetIndex\":0,\"columnId\":" + toDo + ",\"position\":7,\"force\":true}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[1].cards[0].title").value("B"))
                .andExpect(jsonPath("$.columns[1].cards[0].position").value(0));

        api.createCard(inProgress, "Y");

        api.move(a, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":0,\"force\":true}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WIP_LIMIT_EXCEEDED"));

        assertThat(api.titlesInColumn(inProgress)).containsExactly("B", "X", "Y");
        assertThat(api.titlesInColumn(toDo)).containsExactly("A");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }
}
