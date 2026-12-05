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
 * WIP-7 for one card: concurrent moves of the same card must serialize on the
 * card row lock. The losers then see the card already in the target column and
 * are refused, instead of acting on a stale source column and leaving the
 * target with a position gap (I2).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Tag("stress")
class SameCardMoveStressTest {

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
    void concurrentMovesOfTheSameCardLeaveContiguousPositions() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            BoardFixture board = createBoard();
            long cardId = createCard(board.toDo());

            List<Integer> statuses = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> move(cardId, board.done()));

            assertOnlySuccessOrRefusal(iteration, statuses);
            assertThat(statuses.stream().filter(status -> status == 200).count())
                    .as("iteration %d: only the first move of the card can succeed", iteration)
                    .isEqualTo(1L);
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }

    private void assertOnlySuccessOrRefusal(int iteration, List<Integer> statuses) {
        for (int status : statuses) {
            assertThat(status)
                    .as("iteration %d: every move is a 200 or a clean 400, never a 500 or timeout",
                            iteration)
                    .isIn(200, 400);
        }
    }

    private BoardFixture createBoard() throws IOException {
        Outcome created = post("/api/boards", "{\"name\":\"Same-card race\"}");
        assertThat(created.status()).as("board creation, body %s", created.body()).isEqualTo(201);

        JsonNode board = objectMapper.readTree(created.body());
        return new BoardFixture(
                board.get("id").asLong(),
                columnId(board, "To Do"),
                columnId(board, "Done"));
    }

    private long columnId(JsonNode board, String name) {
        for (JsonNode column : board.get("columns")) {
            if (name.equals(column.get("name").asString())) {
                return column.get("id").asLong();
            }
        }
        throw new AssertionError("new board has no '" + name + "' column");
    }

    private long createCard(long columnId) throws IOException {
        Outcome created = post("/api/columns/" + columnId + "/cards",
                "{\"title\":\"Racer\",\"priority\":\"medium\"}");
        assertThat(created.status()).as("card creation, body %s", created.body()).isEqualTo(201);
        return objectMapper.readTree(created.body()).get("id").asLong();
    }

    private int move(long cardId, long targetColumnId) {
        return post("/api/cards/" + cardId + "/move",
                "{\"targetColumnId\":" + targetColumnId + "}").status();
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

    private record BoardFixture(long id, long toDo, long done) {
    }

    private record Outcome(int status, String body) {
    }
}
