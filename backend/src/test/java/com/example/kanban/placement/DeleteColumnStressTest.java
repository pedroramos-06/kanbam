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
 * Column deletion under contention. The pessimistic lock in {@code deleteColumn}
 * is what turns a second delete of the same row into a clean 404 instead of a
 * stale-row 500, and it is what the first test proves: remove the lock and the
 * losers delete a row another transaction already removed.
 *
 * <p>Accepted outcomes are 201, 204 and 404. A 500 or a timeout is a failure.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Tag("stress")
class DeleteColumnStressTest {

    private static final int DELETED = 204;

    private static final int CREATED = 201;

    private static final int NOT_FOUND = 404;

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
    void competingDeletesOfTheSameColumnProduceOneSuccessAndTheRestNotFound() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board board = api.createBoard("Delete race");
            long review = api.createColumn(board.id(), "Review", 4);
            api.createCard(review, "Goes with the column");

            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS, () -> api.deleteColumn(review));

            assertThat(outcomes.stream().filter(outcome -> outcome.status() == DELETED).count())
                    .as("iteration %d: exactly one delete commits", iteration)
                    .isEqualTo(1);
            for (Outcome outcome : outcomes) {
                assertThat(outcome.status())
                        .as("iteration %d: a delete either commits (204) or reports the column "
                                + "already gone (404), never a 500 or a timeout: %s",
                                iteration, outcome.body())
                        .isIn(DELETED, NOT_FOUND);
            }
            assertThat(api.columnCountOnBoard(board.id()))
                    .as("iteration %d: only the deleted column is gone", iteration)
                    .isEqualTo(3);
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }

    @Test
    void deletingWhileCardsAreCreatedNeverReturnsAServerError() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board board = api.createBoard("Delete-create race");
            long review = api.createColumn(board.id(), "Review", 99);

            AtomicInteger next = new AtomicInteger();
            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> next.getAndIncrement() == 0
                            ? api.deleteColumn(review)
                            : api.createCard(review, "Racer"));

            assertThat(outcomes.stream().filter(outcome -> outcome.status() == DELETED).count())
                    .as("iteration %d: the delete commits", iteration)
                    .isEqualTo(1);
            List<Outcome> creates = outcomes.stream()
                    .filter(outcome -> outcome.status() != DELETED)
                    .toList();
            assertThat(creates)
                    .as("iteration %d: every create reports an outcome", iteration)
                    .hasSize(ConcurrencySupport.THREADS - 1);
            for (Outcome outcome : creates) {
                assertThat(outcome.status())
                        .as("iteration %d: a create either lands (201) or finds the column gone "
                                + "(404), never a 500 or a timeout: %s",
                                iteration, outcome.body())
                        .isIn(CREATED, NOT_FOUND);
            }
            assertThat(api.columnCountOnBoard(board.id()))
                    .as("iteration %d: the column is gone", iteration)
                    .isEqualTo(3);
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }
}
