package com.example.kanban.placement;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.kanban.support.BoardApi;
import com.example.kanban.support.BoardApi.Board;
import com.example.kanban.support.BoardApi.Outcome;
import com.example.kanban.support.ConcurrencySupport;
import com.example.kanban.support.InvariantAssertions;
import com.example.kanban.support.RaceAssertions;
import java.util.ArrayList;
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
 * WIP-7, move versus move: with exactly one free slot, N simultaneous moves
 * into the target column must produce one 200 and N-1 clean 409s, never a 500
 * or a timeout. The opposite-direction case proves the ascending-id lock order
 * keeps two crossing moves from deadlocking and loses no card.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Tag("stress")
class MoveVsMoveStressTest {

    private static final int CROSSING_CARDS_PER_SIDE = ConcurrencySupport.THREADS / 2;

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
    void manyCardsCompeteForTheLastSlotInTheTargetColumn() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board board = api.createBoard("Move race");
            long toDo = board.columnId("To Do");
            long inProgress = board.columnId("In Progress");
            api.createCards(inProgress, 2);
            List<Long> racers = api.createCards(toDo, ConcurrencySupport.THREADS);

            AtomicInteger next = new AtomicInteger();
            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> api.move(racers.get(next.getAndIncrement()), inProgress));

            RaceAssertions.assertExactlyOneWinner(
                    api, "move", iteration, inProgress, 3, outcomes, Set.of(200));
            assertThat(api.cardCount(inProgress))
                    .as("iteration %d: final count equals the limit", iteration)
                    .isEqualTo(3);
            for (long racerId : racers) {
                assertThat(api.cardColumnId(racerId))
                        .as("iteration %d: racer %d is still on the board", iteration, racerId)
                        .isIn(toDo, inProgress);
            }
            assertThat(api.cardCount(toDo))
                    .as("iteration %d: only the winner leaves the source column", iteration)
                    .isEqualTo(ConcurrencySupport.THREADS - 1);
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }

    @Test
    void oppositeDirectionMovesDoNotDeadlock() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board board = api.createBoard("Crossing race");
            long toDo = board.columnId("To Do");
            long done = board.columnId("Done");
            List<Long> fromToDo = api.createCards(toDo, CROSSING_CARDS_PER_SIDE);
            List<Long> fromDone = api.createCards(done, CROSSING_CARDS_PER_SIDE);

            AtomicInteger next = new AtomicInteger();
            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> {
                        int slot = next.getAndIncrement();
                        if (slot < CROSSING_CARDS_PER_SIDE) {
                            return api.move(fromToDo.get(slot), done);
                        }
                        return api.move(fromDone.get(slot - CROSSING_CARDS_PER_SIDE), toDo);
                    });

            for (Outcome outcome : outcomes) {
                assertThat(outcome.status())
                        .as("iteration %d: crossing moves with room on both sides both succeed: %s",
                                iteration, outcome.body())
                        .isEqualTo(200);
            }
            assertThat(api.cardCount(toDo))
                    .as("iteration %d: every To Do card is still accounted for", iteration)
                    .isEqualTo(CROSSING_CARDS_PER_SIDE);
            assertThat(api.cardCount(done))
                    .as("iteration %d: every Done card is still accounted for", iteration)
                    .isEqualTo(CROSSING_CARDS_PER_SIDE);

            List<Long> allCards = new ArrayList<>(fromToDo);
            allCards.addAll(fromDone);
            for (long cardId : allCards) {
                assertThat(api.cardColumnId(cardId))
                        .as("iteration %d: card %d is not lost and stayed on its board",
                                iteration, cardId)
                        .isIn(toDo, done);
            }
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }
}
