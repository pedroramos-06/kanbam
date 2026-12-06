package com.example.kanban.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.kanban.support.BoardApi.Outcome;
import java.io.IOException;
import java.util.List;
import java.util.Set;
import tools.jackson.databind.JsonNode;

/**
 * Shared outcome checks for the WIP races: exactly one winner, every loser
 * refused with a structured 409, never a 500 or a timeout.
 */
public final class RaceAssertions {

    private RaceAssertions() {
    }

    /**
     * Asserts that exactly one outcome has a status in {@code successStatuses}
     * and that every other outcome is a 409 {@code WIP_LIMIT_EXCEEDED} naming
     * the target column at its limit.
     */
    public static void assertExactlyOneWinner(
            BoardApi api,
            String race,
            int iteration,
            long targetColumnId,
            int limit,
            List<Outcome> outcomes,
            Set<Integer> successStatuses) throws IOException {
        long winners = outcomes.stream()
                .filter(outcome -> successStatuses.contains(outcome.status()))
                .count();
        assertThat(winners)
                .as("iteration %d: exactly one %s wins the last slot", iteration, race)
                .isEqualTo(1);

        for (Outcome outcome : outcomes) {
            if (successStatuses.contains(outcome.status())) {
                continue;
            }
            assertThat(outcome.status())
                    .as("iteration %d: a loser is refused with 409, not a 500 or timeout: %s",
                            iteration, outcome.body())
                    .isEqualTo(409);

            JsonNode error = api.json(outcome);
            assertThat(error.get("code").asString())
                    .as("iteration %d: refusal code", iteration)
                    .isEqualTo("WIP_LIMIT_EXCEEDED");
            assertThat(error.get("columnId").asLong())
                    .as("iteration %d: refusal names the target column", iteration)
                    .isEqualTo(targetColumnId);
            assertThat(error.get("limit").asInt())
                    .as("iteration %d: refusal names the limit", iteration)
                    .isEqualTo(limit);
            assertThat(error.get("count").asInt())
                    .as("iteration %d: refusal names the count", iteration)
                    .isEqualTo(limit);
        }
    }
}
