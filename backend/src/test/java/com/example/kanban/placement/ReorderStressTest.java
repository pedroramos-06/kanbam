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
 * WIP-5 and I2 under contention: concurrent reorders inside one column never
 * fail (the count does not change) and always leave positions exactly
 * {@code 0..n-1}, with no gaps or duplicates.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Tag("stress")
class ReorderStressTest {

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
    void concurrentReordersLeaveContiguousPositions() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board board = api.createBoard("Reorder race");
            long toDo = board.columnId("To Do");
            List<Long> cards = api.createCards(toDo, ConcurrencySupport.THREADS);

            AtomicInteger next = new AtomicInteger();
            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> {
                        int slot = next.getAndIncrement();
                        int targetIndex = (slot + 1) % ConcurrencySupport.THREADS;
                        return api.move(cards.get(slot), toDo, targetIndex);
                    });

            for (Outcome outcome : outcomes) {
                assertThat(outcome.status())
                        .as("iteration %d: a reorder never changes the count, so all succeed: %s",
                                iteration, outcome.body())
                        .isEqualTo(200);
            }
            assertThat(api.cardCount(toDo))
                    .as("iteration %d: no card is lost or duplicated", iteration)
                    .isEqualTo(ConcurrencySupport.THREADS);
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }
}
