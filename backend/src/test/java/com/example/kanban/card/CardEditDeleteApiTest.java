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
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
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
class CardEditDeleteApiTest {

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
    void editReplacesEveryEditableFieldAndKeepsColumnAndPosition() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        long cardId = api.createCard(inProgress, "Original");
        api.createCard(inProgress, "Second");

        api.patchCard(cardId, """
                {"title":"  Edited  ","description":"New details","dueDate":"2026-12-31","priority":"urgent"}""")
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        {"id":%d,"title":"Edited","description":"New details","dueDate":"2026-12-31",
                         "priority":"urgent","position":0}""".formatted(cardId),
                        JsonCompareMode.STRICT));

        assertThat(api.titlesInColumn(inProgress)).containsExactly("Edited", "Second");
        assertThat(api.positionOf(cardId)).isZero();
        assertThat(api.cardCount(inProgress)).isEqualTo(2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void editIgnoresColumnAndPositionInTheBody() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long cardId = api.createCard(toDo, "Stays put");
        api.createCard(toDo, "Second");

        api.patchCard(cardId, """
                {"title":"Renamed","priority":"high","columnId":%d,"position":5,"force":true}"""
                .formatted(inProgress))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.position").value(0));

        assertThat(jdbc.queryForObject(
                "select column_id from cards where id = ?", Long.class, cardId)).isEqualTo(toDo);
        assertThat(api.titlesInColumn(toDo)).containsExactly("Renamed", "Second");
        assertThat(api.positionsInColumn(toDo)).containsExactly(0, 1);
        assertThat(api.cardCount(inProgress)).isZero();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void editClearsOptionalFieldsWhenTheyAreOmitted() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long cardId = api.createCard(toDo, "Original");

        api.patchCard(cardId, """
                {"title":"Original","description":"Details","dueDate":"2026-12-31","priority":"high"}""")
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject(
                "select description from cards where id = ?", String.class, cardId))
                .isEqualTo("Details");

        api.patchCard(cardId, """
                {"title":"Original","priority":"high"}""")
                .andExpect(status().isOk());

        assertThat(jdbc.queryForObject(
                "select description from cards where id = ?", String.class, cardId)).isNull();
        assertThat(jdbc.queryForObject(
                "select due_date from cards where id = ?", java.sql.Date.class, cardId)).isNull();
        assertThat(api.positionOf(cardId)).isZero();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @ParameterizedTest
    @MethodSource("invalidEditBodies")
    void editValidatesLikeCreateAndChangesNothing(String body) throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long cardId = api.createCard(toDo, "Original");

        api.patchCard(cardId, body)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.titlesInColumn(toDo)).containsExactly("Original");
        assertThat(jdbc.queryForObject(
                "select description from cards where id = ?", String.class, cardId)).isNull();
        assertThat(jdbc.queryForObject(
                "select due_date from cards where id = ?", java.sql.Date.class, cardId)).isNull();
        assertThat(jdbc.queryForObject(
                "select priority from cards where id = ?", String.class, cardId)).isEqualTo("medium");
        assertThat(api.positionOf(cardId)).isZero();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    static Stream<String> invalidEditBodies() {
        return Stream.of(
                """
                        {"title":"   ","priority":"medium"}""",
                """
                        {"description":"No title","priority":"medium"}""",
                "{\"title\":\"" + "a".repeat(121) + "\",\"priority\":\"medium\"}",
                "{\"title\":\"Card\",\"description\":\"" + "d".repeat(2001)
                        + "\",\"priority\":\"medium\"}",
                """
                        {"title":"No priority"}""",
                """
                        {"title":"Card","priority":"blocker"}""",
                """
                        {"title":"Card","priority":1}""",
                """
                        {"title":"Card","dueDate":"20-12-2026","priority":"medium"}""");
    }

    @Test
    void editAcceptsTheLongestValidTitleAndDescription() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long cardId = api.createCard(toDo, "Original");
        String title = "a".repeat(120);
        String description = "d".repeat(2000);

        api.patchCard(cardId, "{\"title\":\"" + title + "\",\"description\":\"" + description
                + "\",\"priority\":\"low\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value(title))
                .andExpect(jsonPath("$.description").value(description));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void editAnUnknownCardReturns404() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.patchCard(999_999L, """
                {"title":"Ghost","priority":"medium"}""")
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Card 999999 not found"}""",
                        JsonCompareMode.STRICT));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void deleteRemovesTheCardAndLeavesContiguousPositions() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        long toDo = board.columnId("To Do");
        api.createCard(inProgress, "One");
        long middle = api.createCard(inProgress, "Two");
        api.createCard(inProgress, "Three");
        api.createCard(toDo, "Elsewhere");

        api.deleteCard(middle)
                .andExpect(status().isNoContent());

        assertThat(api.titlesInColumn(inProgress)).containsExactly("One", "Three");
        assertThat(api.positionsInColumn(inProgress)).containsExactly(0, 1);
        assertThat(api.cardCount(inProgress)).isEqualTo(2);
        assertThat(api.titlesInColumn(toDo)).containsExactly("Elsewhere");
        assertThat(api.positionsInColumn(toDo)).containsExactly(0);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void deletingFromAFullColumnFreesASlot() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "One");
        api.createCard(inProgress, "Two");
        long last = api.createCard(inProgress, "Three");

        api.deleteCard(last)
                .andExpect(status().isNoContent());

        api.postCard(inProgress, """
                {"title":"Four","priority":"medium"}""")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.position").value(2));

        assertThat(api.titlesInColumn(inProgress)).containsExactly("One", "Two", "Four");
        assertThat(api.positionsInColumn(inProgress)).containsExactly(0, 1, 2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void deletingTheOnlyCardLeavesAnEmptyColumn() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long cardId = api.createCard(toDo, "Only");

        api.deleteCard(cardId)
                .andExpect(status().isNoContent());

        assertThat(api.cardCount(toDo)).isZero();
        assertThat(api.positionsInColumn(toDo)).isEmpty();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void deleteAnUnknownCardReturns404() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.deleteCard(999_999L)
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Card 999999 not found"}""",
                        JsonCompareMode.STRICT));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }
}
