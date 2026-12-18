package com.example.kanban.card;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.support.AuthTestSupport;
import com.example.kanban.support.AuthTestSupport.AuthSession;
import com.example.kanban.support.InvariantAssertions;
import com.example.kanban.support.MockMvcBoardApi;
import com.example.kanban.support.MockMvcBoardApi.BoardFixture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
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

    private MockMvcBoardApi api;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        AuthSession owner = new AuthTestSupport(mockMvc, objectMapper, jdbc).signUp("owner");
        api = new MockMvcBoardApi(mockMvc, objectMapper, jdbc, owner);
    }

    @Test
    void reorderingInAFullColumnSucceedsAndReindexes() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "X");
        api.createCard(inProgress, "Y");
        long z = api.createCard(inProgress, "Z");

        api.move(z, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":0}")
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

        assertThat(api.titlesInColumn(inProgress)).containsExactly("Z", "X", "Y");
        assertThat(api.positionsInColumn(inProgress)).containsExactly(0, 1, 2);
        assertThat(api.cardCount(inProgress)).isEqualTo(3);
        assertThat(api.wipLimitInColumn(inProgress)).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void reorderingMovesTheCardToTheRequestedFinalIndex() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long a = api.createCard(toDo, "A");
        api.createCard(toDo, "B");
        api.createCard(toDo, "C");
        api.createCard(toDo, "D");

        api.move(a, "{\"targetColumnId\":" + toDo + ",\"targetIndex\":2}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].cards[0].title").value("B"))
                .andExpect(jsonPath("$.columns[0].cards[1].title").value("C"))
                .andExpect(jsonPath("$.columns[0].cards[2].title").value("A"))
                .andExpect(jsonPath("$.columns[0].cards[3].title").value("D"));

        assertThat(api.titlesInColumn(toDo)).containsExactly("B", "C", "A", "D");
        assertThat(api.positionsInColumn(toDo)).containsExactly(0, 1, 2, 3);
        assertThat(api.positionOf(a)).isEqualTo(2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void reorderingToTheBottomMovesTheCardLast() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long a = api.createCard(toDo, "A");
        api.createCard(toDo, "B");
        api.createCard(toDo, "C");

        api.move(a, "{\"targetColumnId\":" + toDo + ",\"targetIndex\":2}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].cards[2].title").value("A"))
                .andExpect(jsonPath("$.columns[0].cards[2].position").value(2));

        assertThat(api.titlesInColumn(toDo)).containsExactly("B", "C", "A");
        assertThat(api.positionsInColumn(toDo)).containsExactly(0, 1, 2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void reorderWithoutATargetIndexIsRejectedAndChangesNothing() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "X");
        api.createCard(inProgress, "Y");
        long z = api.createCard(inProgress, "Z");

        api.move(z, "{\"targetColumnId\":" + inProgress + "}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "Y", "Z");
        assertThat(api.positionsInColumn(inProgress)).containsExactly(0, 1, 2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void reorderRejectsATargetIndexEqualToTheCount() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "X");
        api.createCard(inProgress, "Y");
        long z = api.createCard(inProgress, "Z");

        api.move(z, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":3}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "Y", "Z");
        assertThat(api.positionsInColumn(inProgress)).containsExactly(0, 1, 2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void reorderRejectsANegativeTargetIndex() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "X");
        api.createCard(inProgress, "Y");
        long z = api.createCard(inProgress, "Z");

        api.move(z, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":-1}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "Y", "Z");
        assertThat(api.positionsInColumn(inProgress)).containsExactly(0, 1, 2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @ParameterizedTest
    @ValueSource(strings = {"1.5", "\"1\"", "1e0", "\"one\""})
    void aNonIntegerTargetIndexIsRefusedAndChangesNothing(String targetIndex) throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "X");
        api.createCard(inProgress, "Y");
        long z = api.createCard(inProgress, "Z");

        api.move(z, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":" + targetIndex + "}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.titlesInColumn(inProgress)).containsExactly("X", "Y", "Z");
        assertThat(api.positionsInColumn(inProgress)).containsExactly(0, 1, 2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void aNonIntegerTargetIndexIsRefusedOnACrossColumnMoveToo() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "Already there");
        long card = api.createCard(toDo, "Mover");

        api.move(card, "{\"targetColumnId\":" + inProgress + ",\"targetIndex\":1.5}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.titlesInColumn(toDo)).containsExactly("Mover");
        assertThat(api.titlesInColumn(inProgress)).containsExactly("Already there");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }
}
