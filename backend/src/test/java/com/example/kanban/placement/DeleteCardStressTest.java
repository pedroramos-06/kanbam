package com.example.kanban.placement;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.kanban.support.BoardApi;
import com.example.kanban.support.BoardApi.Board;
import com.example.kanban.support.BoardApi.Outcome;
import com.example.kanban.support.ConcurrencySupport;
import com.example.kanban.support.InvariantAssertions;
import java.util.List;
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
 * Card deletion under contention. {@code deleteCard} locks the board's columns
 * before the card, then re-indexes the column. The lock keeps a concurrent
 * create or move that appends at the bottom of the same column from committing
 * a position based on the pre-delete count while the delete re-indexes that
 * column: without it the two transactions can leave a gap, for example
 * positions {@code 0..n-2} plus the appended card at {@code n}.
 *
 * <p>Accepted outcomes are 200, 201 and 204. The target column has room, so a
 * 409 cannot happen; a 500 or a timeout is a failure.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Tag("stress")
class DeleteCardStressTest {

    private static final int MOVED = 200;

    private static final int CREATED = 201;

    private static final int DELETED = 204;

    private static final int CARDS_IN_TARGET = 10;

    private static final int MOVERS = 3;

    private static final int CREATORS = ConcurrencySupport.THREADS - 1 - MOVERS;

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
    void deletingWhileCardsAreCreatedAndMovedInKeepsPositionsContiguous() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board board = api.createBoard("Delete-card race");
            long review = api.createColumn(board.id(), "Review", 99);
            long toDo = board.columnId("To Do");
            List<Long> targetCards = api.createCards(review, CARDS_IN_TARGET);
            long victim = targetCards.get(CARDS_IN_TARGET / 2);
            List<Long> movers = api.createCards(toDo, MOVERS);

            AtomicInteger next = new AtomicInteger();
            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> {
                        int slot = next.getAndIncrement();
                        if (slot == 0) {
                            return api.deleteCard(victim);
                        }
                        if (slot <= CREATORS) {
                            return api.createCard(review, "Created " + slot);
                        }
                        return api.move(movers.get(slot - CREATORS - 1), review);
                    });

            assertThat(outcomes.stream().filter(outcome -> outcome.status() == DELETED).count())
                    .as("iteration %d: the delete commits", iteration)
                    .isEqualTo(1);
            for (Outcome outcome : outcomes) {
                assertThat(outcome.status())
                        .as("iteration %d: delete (204), create (201) or move (200), "
                                + "never a 500 or a timeout: %s", iteration, outcome.body())
                        .isIn(DELETED, CREATED, MOVED);
            }
            assertThat(api.cardCount(review))
                    .as("iteration %d: target count is the initial cards plus the appends "
                            + "minus the delete", iteration)
                    .isEqualTo(CARDS_IN_TARGET + CREATORS + MOVERS - 1);
            assertThat(jdbc.queryForObject(
                    "select count(*) from cards where id = ?", Integer.class, victim))
                    .as("iteration %d: the deleted card is gone", iteration)
                    .isZero();
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }
}
