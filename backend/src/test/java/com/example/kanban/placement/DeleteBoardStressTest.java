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
 * Board deletion under contention. {@code deleteBoard} takes the board row lock
 * first and then locks the board's columns, so a second delete, a concurrent
 * rename and a concurrent column create serialize behind it and see a clean
 * outcome instead of a stale-row 500.
 *
 * <p>Accepted outcomes are 200, 201, 204 and 404. A 500 or a timeout is a
 * failure.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Tag("stress")
class DeleteBoardStressTest {

    private static final int DELETED = 204;

    private static final int RENAMED = 200;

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
    void competingDeletesOfTheSameBoardProduceOneSuccessAndTheRestNotFound() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board doomed = api.createBoard("Delete race");
            api.createCard(doomed.columnId("To Do"), "First");
            api.createCard(doomed.columnId("In Progress"), "Second");
            api.createCard(doomed.columnId("Done"), "Third");
            Board survivor = api.createBoard("Survivor");
            api.createCard(survivor.columnId("To Do"), "Stays");

            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS, () -> api.deleteBoard(doomed.id()));

            assertThat(outcomes.stream().filter(outcome -> outcome.status() == DELETED).count())
                    .as("iteration %d: exactly one delete commits", iteration)
                    .isEqualTo(1);
            for (Outcome outcome : outcomes) {
                assertThat(outcome.status())
                        .as("iteration %d: a delete either commits (204) or reports the board "
                                + "already gone (404), never a 500 or a timeout: %s",
                                iteration, outcome.body())
                        .isIn(DELETED, NOT_FOUND);
            }
            assertThat(api.boardCount())
                    .as("iteration %d: only the survivor remains", iteration)
                    .isEqualTo(1);
            InvariantAssertions.assertInvariants(jdbc, survivor.id());
            assertThat(api.deleteBoard(survivor.id()).status())
                    .as("iteration %d: the survivor cleanup commits", iteration)
                    .isEqualTo(DELETED);
        }
    }

    @Test
    void renamingWhileTheBoardIsDeletedNeverReturnsAServerError() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board board = api.createBoard("Rename race");

            AtomicInteger next = new AtomicInteger();
            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> next.getAndIncrement() == 0
                            ? api.deleteBoard(board.id())
                            : api.renameBoard(board.id(), "Renamed"));

            assertThat(outcomes.stream().filter(outcome -> outcome.status() == DELETED).count())
                    .as("iteration %d: the delete commits", iteration)
                    .isEqualTo(1);
            for (Outcome outcome : outcomes) {
                assertThat(outcome.status())
                        .as("iteration %d: a rename either lands (200) or finds the board gone "
                                + "(404); the delete is 204, never a 500 or a timeout: %s",
                                iteration, outcome.body())
                        .isIn(RENAMED, DELETED, NOT_FOUND);
            }
            assertThat(api.boardCount())
                    .as("iteration %d: the board is gone", iteration)
                    .isZero();
        }
    }

    @Test
    void creatingAColumnWhileTheBoardIsDeletedNeverReturnsAServerError() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board board = api.createBoard("Create-column race");

            AtomicInteger next = new AtomicInteger();
            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> next.getAndIncrement() == 0
                            ? api.deleteBoard(board.id())
                            : api.post("/api/boards/" + board.id() + "/columns",
                                    "{\"name\":\"Racer\",\"wipLimit\":4}"));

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
                        .as("iteration %d: a create either lands (201) or finds the board gone "
                                + "(404), never a 500 or a timeout: %s",
                                iteration, outcome.body())
                        .isIn(CREATED, NOT_FOUND);
            }
            assertThat(api.boardCount())
                    .as("iteration %d: the board is gone", iteration)
                    .isZero();
        }
    }
}
