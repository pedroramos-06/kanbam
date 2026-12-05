package com.example.kanban.placement;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.kanban.support.ConcurrencySupport;
import com.example.kanban.support.InvariantAssertions;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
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

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    @LocalServerPort
    private int port;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    @BeforeEach
    void clearBoards() {
        jdbc.update("delete from boards");
    }

    @Test
    void oneFreeSlotAndManyCompetingCreatesProduceExactlyOneCard() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            BoardFixture board = createBoard();
            fillTwoOfThreeSlots(iteration, board);

            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> post("/api/columns/" + board.columnId() + "/cards",
                            "{\"title\":\"Racer\",\"priority\":\"medium\"}"));

            assertExactlyOneWinner(iteration, board, outcomes);
            assertThat(cardCount(board.columnId()))
                    .as("iteration %d: final count equals the limit", iteration)
                    .isEqualTo(3);
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }

    private void fillTwoOfThreeSlots(int iteration, BoardFixture board) {
        for (int i = 0; i < 2; i++) {
            Outcome outcome = post("/api/columns/" + board.columnId() + "/cards",
                    "{\"title\":\"Existing " + i + "\",\"priority\":\"medium\"}");
            assertThat(outcome.status())
                    .as("iteration %d: filling slot %d, body %s", iteration, i, outcome.body())
                    .isEqualTo(201);
        }
    }

    private void assertExactlyOneWinner(int iteration, BoardFixture board, List<Outcome> outcomes)
            throws IOException {
        long winners = outcomes.stream().filter(outcome -> outcome.status() == 201).count();
        assertThat(winners)
                .as("iteration %d: exactly one create wins the last slot", iteration)
                .isEqualTo(1);

        for (Outcome outcome : outcomes) {
            if (outcome.status() == 201) {
                continue;
            }
            assertThat(outcome.status())
                    .as("iteration %d: a loser is refused with 409, not a 500 or timeout: %s",
                            iteration, outcome.body())
                    .isEqualTo(409);

            JsonNode error = objectMapper.readTree(outcome.body());
            assertThat(error.get("code").asString())
                    .as("iteration %d: refusal code", iteration)
                    .isEqualTo("WIP_LIMIT_EXCEEDED");
            assertThat(error.get("columnId").asLong())
                    .as("iteration %d: refusal names the column", iteration)
                    .isEqualTo(board.columnId());
            assertThat(error.get("limit").asInt())
                    .as("iteration %d: refusal names the limit", iteration)
                    .isEqualTo(3);
            assertThat(error.get("count").asInt())
                    .as("iteration %d: refusal names the count", iteration)
                    .isEqualTo(3);
        }
    }

    private BoardFixture createBoard() throws IOException {
        Outcome created = post("/api/boards", "{\"name\":\"Race\"}");
        assertThat(created.status()).as("board creation, body %s", created.body()).isEqualTo(201);

        JsonNode board = objectMapper.readTree(created.body());
        for (JsonNode column : board.get("columns")) {
            if ("In Progress".equals(column.get("name").asString())) {
                return new BoardFixture(board.get("id").asLong(), column.get("id").asLong());
            }
        }
        throw new AssertionError("new board has no 'In Progress' column");
    }

    private Outcome post(String path, String json) {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .header("Content-Type", "application/json")
                .timeout(Duration.ofSeconds(30))
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();
        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            return new Outcome(response.statusCode(), response.body());
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return new Outcome(-1, "interrupted");
        } catch (IOException exception) {
            return new Outcome(-1, exception.toString());
        }
    }

    private int cardCount(long columnId) {
        return jdbc.queryForObject(
                "select count(*) from cards where column_id = ?", Integer.class, columnId);
    }

    private record BoardFixture(long id, long columnId) {
    }

    private record Outcome(int status, String body) {
    }
}
