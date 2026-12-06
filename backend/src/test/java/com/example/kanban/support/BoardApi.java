package com.example.kanban.support;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Drives the board API over real HTTP for the race tests, and reads the
 * resulting rows through JDBC so assertions do not depend on the code under
 * test.
 *
 * <p>Every request opens its own connection and transaction on the running
 * server, which is what makes the races real. The helpers exist so each race
 * test states its scenario, not its plumbing.
 */
public final class BoardApi {

    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(10);

    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(30);

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(CONNECT_TIMEOUT)
            .build();

    private final ObjectMapper objectMapper;

    private final JdbcTemplate jdbc;

    private final int port;

    public BoardApi(int port, ObjectMapper objectMapper, JdbcTemplate jdbc) {
        this.port = port;
        this.objectMapper = objectMapper;
        this.jdbc = jdbc;
    }

    /** Deletes every board; the cascade removes its columns and cards. */
    public void clearBoards() {
        jdbc.update("delete from boards");
    }

    public Outcome post(String path, String json) {
        return send("POST", path, json);
    }

    private Outcome send(String method, String path, String json) {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .header("Content-Type", "application/json")
                .timeout(REQUEST_TIMEOUT)
                .method(method, HttpRequest.BodyPublishers.ofString(json))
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

    public Outcome createCard(long columnId, String title) {
        return post("/api/columns/" + columnId + "/cards",
                "{\"title\":\"" + title + "\",\"priority\":\"medium\"}");
    }

    public List<Long> createCards(long columnId, int count) throws IOException {
        List<Long> ids = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            Outcome created = createCard(columnId, "Racer " + i);
            assertThat(created.status()).as("card creation, body %s", created.body()).isEqualTo(201);
            ids.add(json(created).get("id").asLong());
        }
        return ids;
    }

    public Outcome move(long cardId, long targetColumnId) {
        return post("/api/cards/" + cardId + "/move",
                "{\"targetColumnId\":" + targetColumnId + "}");
    }

    public Outcome move(long cardId, long targetColumnId, int targetIndex) {
        return post("/api/cards/" + cardId + "/move",
                "{\"targetColumnId\":" + targetColumnId + ",\"targetIndex\":" + targetIndex + "}");
    }

    public Outcome patchColumn(long columnId, String name, int wipLimit) {
        return send("PATCH", "/api/columns/" + columnId,
                "{\"name\":\"" + name + "\",\"wipLimit\":" + wipLimit + "}");
    }

    /** Creates a column and returns its id; fails the test if the API refuses it. */
    public long createColumn(long boardId, String name, int wipLimit) throws IOException {
        Outcome created = post("/api/boards/" + boardId + "/columns",
                "{\"name\":\"" + name + "\",\"wipLimit\":" + wipLimit + "}");
        assertThat(created.status()).as("column creation, body %s", created.body()).isEqualTo(201);
        return json(created).get("id").asLong();
    }

    public Outcome deleteColumn(long columnId) {
        return send("DELETE", "/api/columns/" + columnId, "");
    }

    public Outcome deleteBoard(long boardId) {
        return send("DELETE", "/api/boards/" + boardId, "");
    }

    public Outcome renameBoard(long boardId, String name) {
        return send("PATCH", "/api/boards/" + boardId, "{\"name\":\"" + name + "\"}");
    }

    public Outcome deleteCard(long cardId) {
        return send("DELETE", "/api/cards/" + cardId, "");
    }

    public Board createBoard(String name) throws IOException {
        Outcome created = post("/api/boards", "{\"name\":\"" + name + "\"}");
        assertThat(created.status()).as("board creation, body %s", created.body()).isEqualTo(201);

        JsonNode board = json(created);
        List<Column> columns = new ArrayList<>();
        for (JsonNode column : board.get("columns")) {
            columns.add(new Column(column.get("id").asLong(), column.get("name").asString()));
        }
        return new Board(board.get("id").asLong(), columns);
    }

    public JsonNode json(Outcome outcome) throws IOException {
        return objectMapper.readTree(outcome.body());
    }

    public int cardCount(long columnId) {
        return jdbc.queryForObject(
                "select count(*) from cards where column_id = ?", Integer.class, columnId);
    }

    public int columnCountOnBoard(long boardId) {
        return jdbc.queryForObject(
                "select count(*) from board_columns where board_id = ?", Integer.class, boardId);
    }

    public int boardCount() {
        return jdbc.queryForObject("select count(*) from boards", Integer.class);
    }

    public int wipLimitInColumn(long columnId) {
        return jdbc.queryForObject(
                "select wip_limit from board_columns where id = ?", Integer.class, columnId);
    }

    /** Fails the test if the card is gone; returns the column it lives in. */
    public long cardColumnId(long cardId) {
        return jdbc.queryForObject(
                "select column_id from cards where id = ?", Long.class, cardId);
    }

    public record Outcome(int status, String body) {
    }

    public record Board(long id, List<Column> columns) {

        public long columnId(String name) {
            return columns.stream()
                    .filter(column -> column.name().equals(name))
                    .findFirst()
                    .orElseThrow(() -> new AssertionError("new board has no '" + name + "' column"))
                    .id();
        }
    }

    public record Column(long id, String name) {
    }
}
