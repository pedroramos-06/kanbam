package com.example.kanban.placement;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.kanban.support.BoardApi;
import com.example.kanban.support.BoardApi.Board;
import com.example.kanban.support.BoardApi.Outcome;
import com.example.kanban.support.ConcurrencySupport;
import com.example.kanban.support.InvariantAssertions;
import com.example.kanban.support.RaceAssertions;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.ObjectMapper;

/**
 * WIP-7, create versus move: with exactly one free slot, a mix of simultaneous
 * creates and moves into the target column must produce exactly one success and
 * N-1 clean 409s, never a 500 or a timeout. Every source card must still exist
 * on its board afterward.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Tag("stress")
class CreateVsMoveStressTest {

    @LocalServerPort
    private int port;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    private BoardApi api;

    @BeforeEach
    void setUp() throws Exception {
        api = new BoardApi(port, objectMapper, jdbc);
        api.clearBoards();
        jdbc.update("delete from users");
        api.signUp("owner");
    }

    @Test
    void competingCreatesAndMovesFillOnlyOneSlot() throws Exception {
        int movers = ConcurrencySupport.THREADS / 2;

        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board board = api.createBoard("Create-move race");
            long toDo = board.columnId("To Do");
            long inProgress = board.columnId("In Progress");
            api.createCards(inProgress, 2);
            List<Long> sourceCards = api.createCards(toDo, movers);

            AtomicInteger next = new AtomicInteger();
            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> {
                        int slot = next.getAndIncrement();
                        if (slot % 2 == 0) {
                            return api.createCard(inProgress, "Racer");
                        }
                        return api.move(sourceCards.get(slot / 2), inProgress);
                    });

            RaceAssertions.assertExactlyOneWinner(
                    api, "create or move", iteration, inProgress, 3, outcomes, Set.of(200, 201));
            assertThat(api.cardCount(inProgress))
                    .as("iteration %d: final count equals the limit", iteration)
                    .isEqualTo(3);

            for (long cardId : sourceCards) {
                assertThat(api.cardColumnId(cardId))
                        .as("iteration %d: source card %d is not lost", iteration, cardId)
                        .isIn(toDo, inProgress);
            }
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }
}
