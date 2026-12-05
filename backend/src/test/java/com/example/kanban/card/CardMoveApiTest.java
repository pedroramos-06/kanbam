package com.example.kanban.card;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.support.InvariantAssertions;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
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

    @BeforeEach
    void clearBoards() {
        jdbc.update("delete from boards");
    }

    @Test
    void moveIntoAColumnWithRoomInsertsAtTargetIndexAndReindexesBothColumns() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        createCard(toDo, "A");
        createCard(toDo, "B");
        long c = createCard(toDo, "C");
        createCard(inProgress, "X");
        createCard(inProgress, "Y");

        move(c, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":1}")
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

        assertThat(titlesInColumn(toDo)).containsExactly("A", "B");
        assertThat(titlesInColumn(inProgress)).containsExactly("X", "C", "Y");
        assertThat(cardCount(inProgress)).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveFromAHigherIdColumnToALowerIdColumnReindexesBothColumns() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long done = board.columnId("Done");
        createCard(toDo, "X");
        createCard(toDo, "Y");
        long a = createCard(done, "A");

        move(a, "{\"targetColumnId\":" + toDo + ",\"targetIndex\":1}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].cards.length()").value(3))
                .andExpect(jsonPath("$.columns[0].cards[0].title").value("X"))
                .andExpect(jsonPath("$.columns[0].cards[1].title").value("A"))
                .andExpect(jsonPath("$.columns[0].cards[2].title").value("Y"))
                .andExpect(jsonPath("$.columns[2].cards").isEmpty());

        assertThat(titlesInColumn(toDo)).containsExactly("X", "A", "Y");
        assertThat(titlesInColumn(done)).isEmpty();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void movingACardFromTheMiddleReindexesTheSourceColumn() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        createCard(toDo, "A");
        long b = createCard(toDo, "B");
        createCard(toDo, "C");

        move(b, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":0}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].cards.length()").value(2))
                .andExpect(jsonPath("$.columns[0].cards[0].title").value("A"))
                .andExpect(jsonPath("$.columns[0].cards[0].position").value(0))
                .andExpect(jsonPath("$.columns[0].cards[1].title").value("C"))
                .andExpect(jsonPath("$.columns[0].cards[1].position").value(1))
                .andExpect(jsonPath("$.columns[1].cards[0].title").value("B"))
                .andExpect(jsonPath("$.columns[1].cards[0].position").value(0));

        assertThat(titlesInColumn(toDo)).containsExactly("A", "C");
        assertThat(positionsInColumn(toDo)).containsExactly(0, 1);
        assertThat(positionOf(b)).isZero();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveWithoutTargetIndexLandsAtTheBottom() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long card = createCard(toDo, "A");
        createCard(inProgress, "X");

        move(card, "{\"targetColumnId\":" + inProgress + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[1].cards[1].title").value("A"))
                .andExpect(jsonPath("$.columns[1].cards[1].position").value(1));

        assertThat(titlesInColumn(inProgress)).containsExactly("X", "A");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveIntoAnEmptyColumnLandsAtPositionZero() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long done = board.columnId("Done");
        long a = createCard(toDo, "A");
        createCard(toDo, "B");

        move(a, "{\"targetColumnId\":" + done + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].cards.length()").value(1))
                .andExpect(jsonPath("$.columns[2].cards.length()").value(1))
                .andExpect(jsonPath("$.columns[2].cards[0].title").value("A"))
                .andExpect(jsonPath("$.columns[2].cards[0].position").value(0));

        assertThat(titlesInColumn(toDo)).containsExactly("B");
        assertThat(titlesInColumn(done)).containsExactly("A");
        assertThat(positionsInColumn(done)).containsExactly(0);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void movingIntoAFullColumnIsRefusedAndChangesNothing() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        createCard(toDo, "A");
        long b = createCard(toDo, "B");
        createCard(inProgress, "X");
        createCard(inProgress, "Y");
        createCard(inProgress, "Z");

        move(b, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":0}")
                .andExpect(status().isConflict())
                .andExpect(content().json("""
                        {"status":409,"code":"WIP_LIMIT_EXCEEDED","message":"Column 'In Progress' is full (3/3).",
                         "columnId":%d,"limit":3,"count":3}""".formatted(inProgress),
                        JsonCompareMode.STRICT));

        assertThat(titlesInColumn(toDo)).containsExactly("A", "B");
        assertThat(positionOf(b)).isEqualTo(1);
        assertThat(titlesInColumn(inProgress)).containsExactly("X", "Y", "Z");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveRequiresADifferentTargetColumn() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long a = createCard(toDo, "A");
        createCard(toDo, "B");

        move(a, "{\"targetColumnId\":" + toDo + ",\"targetIndex\":1}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(titlesInColumn(toDo)).containsExactly("A", "B");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveRequiresATargetColumn() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long card = createCard(toDo, "A");

        move(card, "{\"targetColumnId\":null,\"targetIndex\":0}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(titlesInColumn(toDo)).containsExactly("A");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveRejectsATargetIndexAboveTheTargetCount() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long card = createCard(toDo, "A");
        createCard(inProgress, "X");
        createCard(inProgress, "Y");

        move(card, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":3}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(titlesInColumn(toDo)).containsExactly("A");
        assertThat(titlesInColumn(inProgress)).containsExactly("X", "Y");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveRejectsANegativeTargetIndex() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long card = createCard(toDo, "A");

        move(card, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":-1}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(titlesInColumn(toDo)).containsExactly("A");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveRejectsAnUnknownTargetColumn() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long card = createCard(toDo, "A");

        move(card, "{\"targetColumnId\":999999}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(titlesInColumn(toDo)).containsExactly("A");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void moveRejectsACrossBoardMove() throws Exception {
        BoardFixture first = createBoard("First");
        BoardFixture second = createBoard("Second");
        long card = createCard(first.columnId("To Do"), "A");

        move(card, "{\"targetColumnId\":" + second.columnId("In Progress") + "}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(titlesInColumn(first.columnId("To Do"))).containsExactly("A");
        assertThat(titlesInColumn(second.columnId("In Progress"))).isEmpty();
        InvariantAssertions.assertInvariants(jdbc, first.id());
        InvariantAssertions.assertInvariants(jdbc, second.id());
    }

    @Test
    void moveUnknownCardReturns404() throws Exception {
        BoardFixture board = createBoard("Sprint");

        move(999_999L, "{\"targetColumnId\":" + board.columnId("In Progress") + "}")
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Card 999999 not found"}""",
                        JsonCompareMode.STRICT));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void extraBodyPropertiesAreIgnoredAndCannotBypassTheLimit() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long a = createCard(toDo, "A");
        long b = createCard(toDo, "B");
        createCard(inProgress, "X");

        move(b, "{\"targetColumnId\":" + inProgress
                + ",\"targetIndex\":0,\"columnId\":" + toDo + ",\"position\":7,\"force\":true}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[1].cards[0].title").value("B"))
                .andExpect(jsonPath("$.columns[1].cards[0].position").value(0));

        createCard(inProgress, "Y");

        move(a, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":0,\"force\":true}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WIP_LIMIT_EXCEEDED"));

        assertThat(titlesInColumn(inProgress)).containsExactly("B", "X", "Y");
        assertThat(titlesInColumn(toDo)).containsExactly("A");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    private ResultActions move(long cardId, String json) throws Exception {
        return mockMvc.perform(post("/api/cards/{id}/move", cardId)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    private long createCard(long columnId, String title) throws Exception {
        String body = mockMvc.perform(post("/api/columns/{columnId}/cards", columnId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"" + title + "\",\"priority\":\"medium\"}"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(body).get("id").asLong();
    }

    private BoardFixture createBoard(String name) throws Exception {
        String body = mockMvc.perform(post("/api/boards")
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

    private List<String> titlesInColumn(long columnId) {
        return jdbc.queryForList(
                "select title from cards where column_id = ? order by position",
                String.class,
                columnId);
    }

    private List<Integer> positionsInColumn(long columnId) {
        return jdbc.queryForList(
                "select position from cards where column_id = ? order by position",
                Integer.class,
                columnId);
    }

    private int positionOf(long cardId) {
        return jdbc.queryForObject("select position from cards where id = ?", Integer.class, cardId);
    }

    private int cardCount(long columnId) {
        return jdbc.queryForObject(
                "select count(*) from cards where column_id = ?", Integer.class, columnId);
    }

    private record BoardFixture(long id, Map<String, Long> columnIds) {

        long columnId(String name) {
            Long id = columnIds.get(name);
            assertThat(id).as("board has a column named '%s'", name).isNotNull();
            return id;
        }
    }
}
