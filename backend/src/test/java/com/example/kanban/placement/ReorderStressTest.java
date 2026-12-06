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
 * WIP-5 and I2 under contention: concurrent reorders inside one column never
 * fail (the count does not change) and always leave positions exactly
 * {@code 0..n-1}, with no gaps or duplicates.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Tag("stress")
class ReorderStressTest {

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
    void concurrentReordersLeaveContiguousPositions() throws Exception {
        for (int iteration = 0; iteration < ConcurrencySupport.ITERATIONS; iteration++) {
            BoardFixture board = createBoard();
            List<Long> cards = createCards(board.toDo(), ConcurrencySupport.THREADS);

            AtomicInteger next = new AtomicInteger();
            List<Outcome> outcomes = ConcurrencySupport.runTogether(
                    ConcurrencySupport.THREADS,
                    () -> {
                        int slot = next.getAndIncrement();
                        int targetIndex = (slot + 1) % ConcurrencySupport.THREADS;
                        return post("/api/cards/" + cards.get(slot) + "/move",
                                "{\"targetColumnId\":" + board.toDo()
                                        + ",\"targetIndex\":" + targetIndex + "}");
                    });

            for (Outcome outcome : outcomes) {
                assertThat(outcome.status())
                        .as("iteration %d: a reorder never changes the count, so all succeed: %s",
                                iteration, outcome.body())
                        .isEqualTo(200);
            }
            assertThat(cardCount(board.toDo()))
                    .as("iteration %d: no card is lost or duplicated", iteration)
                    .isEqualTo(ConcurrencySupport.THREADS);
            InvariantAssertions.assertInvariants(jdbc, board.id());
        }
    }

    private List<Long> createCards(long columnId, int count) throws IOException {
        List<Long> ids = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            Outcome created = post("/api/columns/" + columnId + "/cards",
                    "{\"title\":\"Racer " + i + "\",\"priority\":\"medium\"}");
            assertThat(created.status()).as("card creation, body %s", created.body()).isEqualTo(201);
            ids.add(objectMapper.readTree(created.body()).get("id").asLong());
        }
        return ids;
    }

    private BoardFixture createBoard() throws IOException {
        Outcome created = post("/api/boards", "{\"name\":\"Reorder race\"}");
        assertThat(created.status()).as("board creation, body %s", created.body()).isEqualTo(201);

        JsonNode board = objectMapper.readTree(created.body());
        return new BoardFixture(board.get("id").asLong(), columnId(board, "To Do"));
    }

    private long columnId(JsonNode board, String name) {
        for (JsonNode column : board.get("columns")) {
            if (name.equals(column.get("name").asString())) {
                return column.get("id").asLong();
            }
        }
        throw new AssertionError("new board has no '" + name + "' column");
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

    private record BoardFixture(long id, long toDo) {
    }

    private record Outcome(int status, String body) {
    }
}
