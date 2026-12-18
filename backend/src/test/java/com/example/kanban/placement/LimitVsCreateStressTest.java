package com.example.kanban.placement;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.kanban.support.BoardApi;
import com.example.kanban.support.BoardApi.Board;
import com.example.kanban.support.BoardApi.Outcome;
import com.example.kanban.support.ConcurrencySupport;
import com.example.kanban.support.InvariantAssertions;
import java.util.ArrayList;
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
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * WIP-7, limit-lowering versus create: with one free slot, one request lowers
 * the limit to the current count while N-1 requests create a card. Either the
 * lowering wins and every create is refused, or one create wins and the
 * lowering is refused; there is never more than one winner and I1 holds.
 *
 * <p>Only one lowering is sent because several identical lowerings could all
 * validly succeed when the count is unchanged.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Tag("stress")
class LimitVsCreateStressTest {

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
    void oneLoweringAndManyCompetingCreatesProduceExactlyOneWinner() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            Board board = api.createBoard("Race");
            long inProgress = board.columnId("In Progress");
            api.createCards(inProgress, 2);

            AtomicInteger nextTask = new AtomicInteger();
            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> {
                        int slot = nextTask.getAndIncrement();
                        return slot == 0
                                ? api.patchColumn(inProgress, "In Progress", 2)
                                : api.createCard(inProgress, "Racer " + slot);
                    });

            List<Outcome> winners = outcomes.stream()
                    .filter(outcome -> outcome.status() == 200 || outcome.status() == 201)
                    .toList();
            assertThat(winners)
                    .as("iteration %d: exactly one request wins the last slot", iteration)
                    .hasSize(1);

            Outcome winner = winners.get(0);
            boolean loweringWon = winner.status() == 200;
            int expectedLimit = loweringWon ? 2 : 3;
            int expectedCount = loweringWon ? 2 : 3;

            List<String> loserCodes = new ArrayList<>();
            for (Outcome outcome : outcomes) {
                if (outcome == winner) {
                    continue;
                }
                assertThat(outcome.status())
                        .as("iteration %d: a loser is refused with 409, not a 500 or timeout: %s",
                                iteration, outcome.body())
                        .isEqualTo(409);

                JsonNode error = api.json(outcome);
                String code = error.get("code").asString();
                loserCodes.add(code);
                if (loweringWon) {
                    assertThat(code)
                            .as("iteration %d: a create after the lowering is refused", iteration)
                            .isEqualTo("WIP_LIMIT_EXCEEDED");
                    assertThat(error.get("columnId").asLong())
                            .as("iteration %d: refusal names the column", iteration)
                            .isEqualTo(inProgress);
                    assertThat(error.get("limit").asInt())
                            .as("iteration %d: refusal names the lowered limit", iteration)
                            .isEqualTo(2);
                    assertThat(error.get("count").asInt())
                            .as("iteration %d: refusal names the count", iteration)
                            .isEqualTo(2);
                } else {
                    assertThat(code)
                            .as("iteration %d: a loser is either a full column or the refused lowering",
                                    iteration)
                            .isIn("WIP_LIMIT_EXCEEDED", "LIMIT_BELOW_CARD_COUNT");
                }
            }

            assertThat(loserCodes.stream().filter("LIMIT_BELOW_CARD_COUNT"::equals).count())
                    .as("iteration %d: only the lowering can be below the count", iteration)
                    .isEqualTo(loweringWon ? 0 : 1);
            assertThat(api.cardCount(inProgress))
                    .as("iteration %d: final count", iteration)
                    .isEqualTo(expectedCount);
            assertThat(api.wipLimitInColumn(inProgress))
                    .as("iteration %d: final limit", iteration)
                    .isEqualTo(expectedLimit);
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }
}
