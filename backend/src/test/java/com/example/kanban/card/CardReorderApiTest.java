package com.example.kanban.card;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CardReorderApiTest {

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
    void reorderingInAFullColumnSucceedsAndReindexes() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        createCard(inProgress, "X");
        createCard(inProgress, "Y");
        long z = createCard(inProgress, "Z");

        move(z, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":0}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[1].name").value("In Progress"))
                .andExpect(jsonPath("$.columns[1].wipLimit").value(3))
                .andExpect(jsonPath("$.columns[1].cards.length()").value(3))
                .andExpect(jsonPath("$.columns[1].cards[0].title").value("Z"))
                .andExpect(jsonPath("$.columns[1].cards[0].position").value(0))
                .andExpect(jsonPath("$.columns[1].cards[1].title").value("X"))
                .andExpect(jsonPath("$.columns[1].cards[1].position").value(1))
                .andExpect(jsonPath("$.columns[1].cards[2].title").value("Y"))
                .andExpect(jsonPath("$.columns[1].cards[2].position").value(2));

        assertThat(titlesInColumn(inProgress)).containsExactly("Z", "X", "Y");
        assertThat(positionsInColumn(inProgress)).containsExactly(0, 1, 2);
        assertThat(cardCount(inProgress)).isEqualTo(3);
        assertThat(wipLimitInColumn(inProgress)).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void reorderingMovesTheCardToTheRequestedFinalIndex() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long a = createCard(toDo, "A");
        createCard(toDo, "B");
        createCard(toDo, "C");
        createCard(toDo, "D");

        move(a, "{\"targetColumnId\":" + toDo + ",\"targetIndex\":2}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].cards[0].title").value("B"))
                .andExpect(jsonPath("$.columns[0].cards[1].title").value("C"))
                .andExpect(jsonPath("$.columns[0].cards[2].title").value("A"))
                .andExpect(jsonPath("$.columns[0].cards[3].title").value("D"));

        assertThat(titlesInColumn(toDo)).containsExactly("B", "C", "A", "D");
        assertThat(positionsInColumn(toDo)).containsExactly(0, 1, 2, 3);
        assertThat(positionOf(a)).isEqualTo(2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void reorderingToTheBottomMovesTheCardLast() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long a = createCard(toDo, "A");
        createCard(toDo, "B");
        createCard(toDo, "C");

        move(a, "{\"targetColumnId\":" + toDo + ",\"targetIndex\":2}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].cards[2].title").value("A"))
                .andExpect(jsonPath("$.columns[0].cards[2].position").value(2));

        assertThat(titlesInColumn(toDo)).containsExactly("B", "C", "A");
        assertThat(positionsInColumn(toDo)).containsExactly(0, 1, 2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void reorderWithoutATargetIndexIsRejectedAndChangesNothing() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        createCard(inProgress, "X");
        createCard(inProgress, "Y");
        long z = createCard(inProgress, "Z");

        move(z, "{\"targetColumnId\":" + inProgress + "}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(titlesInColumn(inProgress)).containsExactly("X", "Y", "Z");
        assertThat(positionsInColumn(inProgress)).containsExactly(0, 1, 2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void reorderRejectsATargetIndexEqualToTheCount() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        createCard(inProgress, "X");
        createCard(inProgress, "Y");
        long z = createCard(inProgress, "Z");

        move(z, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":3}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(titlesInColumn(inProgress)).containsExactly("X", "Y", "Z");
        assertThat(positionsInColumn(inProgress)).containsExactly(0, 1, 2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void reorderRejectsANegativeTargetIndex() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        createCard(inProgress, "X");
        createCard(inProgress, "Y");
        long z = createCard(inProgress, "Z");

        move(z, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":-1}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(titlesInColumn(inProgress)).containsExactly("X", "Y", "Z");
        assertThat(positionsInColumn(inProgress)).containsExactly(0, 1, 2);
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

    private int wipLimitInColumn(long columnId) {
        return jdbc.queryForObject(
                "select wip_limit from board_columns where id = ?", Integer.class, columnId);
    }

    private record BoardFixture(long id, Map<String, Long> columnIds) {

        long columnId(String name) {
            Long id = columnIds.get(name);
            assertThat(id).as("board has a column named '%s'", name).isNotNull();
            return id;
        }
    }
}
