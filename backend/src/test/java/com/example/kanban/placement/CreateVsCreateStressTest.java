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
 * WIP-7, create versus create: with exactly one free slot, N simultaneous
 * creates must produce one 201 and N-1 clean 409s, never a 500 or a timeout.
 *
 * <p>Runs against a real HTTP server so every request gets its own connection
 * and transaction, which is what makes the race real.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Tag("stress")
class CreateVsCreateStressTest {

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
    void oneFreeSlotAndManyCompetingCreatesProduceExactlyOneCard() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board board = api.createBoard("Race");
            long inProgress = board.columnId("In Progress");
            api.createCards(inProgress, 2);

            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> api.createCard(inProgress, "Racer"));

            RaceAssertions.assertExactlyOneWinner(
                    api, "create", iteration, inProgress, 3, outcomes, Set.of(201));
            assertThat(api.cardCount(inProgress))
                    .as("iteration %d: final count equals the limit", iteration)
                    .isEqualTo(3);
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }
}
