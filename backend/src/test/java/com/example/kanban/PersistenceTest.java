package com.example.kanban;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import com.example.kanban.board.BoardDtos;
import com.example.kanban.board.BoardDtos.BoardResponse;
import com.example.kanban.board.BoardDtos.UpdateBoardRequest;
import com.example.kanban.board.BoardService;
import com.example.kanban.board.SortMode;
import com.example.kanban.card.CardDtos.CardResponse;
import com.example.kanban.card.CardDtos.CreateCardRequest;
import com.example.kanban.card.CardDtos.MoveCardRequest;
import com.example.kanban.card.Priority;
import com.example.kanban.column.ColumnDtos.UpdateColumnRequest;
import com.example.kanban.placement.PlacementService;
import com.example.kanban.support.InvariantAssertions;
import com.example.kanban.user.User;
import com.example.kanban.user.UserRepository;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * PERSIST-1: boards, columns, cards, limits, positions and sort modes survive a
 * restart. Two application contexts are started against the same temporary
 * file-mode H2 database: the first seeds data and closes, the second reads it
 * back through the real service layer.
 */
class PersistenceTest {

    @TempDir
    Path tempDir;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void everythingSurvivesRestartingTheApplicationOnTheSameFileDatabase() {
        String databaseUrl = "jdbc:h2:file:" + tempDir.resolve("kanban") + ";LOCK_TIMEOUT=10000";

        long boardId;
        BoardResponse before;
        try (ConfigurableApplicationContext first = start(databaseUrl)) {
            authenticate(first);
            boardId = seed(first);
            before = first.getBean(BoardService.class).get(boardId);
            InvariantAssertions.assertInvariants(first.getBean(JdbcTemplate.class), boardId);
        }

        assertThat(tempDir.resolve("kanban.mv.db"))
                .as("the first context must have written a file database")
                .isRegularFile();

        try (ConfigurableApplicationContext second = start(databaseUrl)) {
            authenticate(second);
            assertStateAfterRestart(second, boardId, before);
            InvariantAssertions.assertInvariants(second.getBean(JdbcTemplate.class), boardId);
        }
    }

    /**
     * Sets the security context the service layer reads through {@code CurrentUser}.
     * The user is created once on the first run and looked up again after the restart.
     */
    private static void authenticate(ConfigurableApplicationContext context) {
        UserRepository users = context.getBean(UserRepository.class);
        User user = users.findByUsername("owner")
                .orElseGet(() -> users.saveAndFlush(new User("owner", "Owner", "$2a$10$hash")));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(user.getId(), null, List.of()));
    }

    private static ConfigurableApplicationContext start(String databaseUrl) {
        return new SpringApplicationBuilder(KanbanApplication.class)
                .web(WebApplicationType.NONE)
                .run("--spring.datasource.url=" + databaseUrl);
    }

    private static long seed(ConfigurableApplicationContext context) {
        BoardService boards = context.getBean(BoardService.class);
        PlacementService placement = context.getBean(PlacementService.class);

        BoardResponse board = boards.create("Restart board");
        long toDo = columnId(board, "To Do");
        long inProgress = columnId(board, "In Progress");

        // Non-default limits, changed through placement so the WIP rules apply.
        placement.updateColumn(toDo, new UpdateColumnRequest("To Do", 7));
        placement.updateColumn(inProgress, new UpdateColumnRequest("In Progress", 5));

        placement.createCard(toDo, new CreateCardRequest("A", null, null, Priority.low));
        placement.createCard(toDo, new CreateCardRequest("B", null, null, Priority.medium));
        CardResponse cardToMove = placement.createCard(
                toDo, new CreateCardRequest("C", null, null, Priority.high));
        // Reorder so the stored custom position is not creation order either.
        placement.moveCard(cardToMove.id(), new MoveCardRequest(toDo, 0));

        placement.createCard(
                inProgress,
                new CreateCardRequest(
                        "Blocked", "waiting on review", LocalDate.of(2026, 12, 20), Priority.urgent));

        boards.update(board.id(), new UpdateBoardRequest(null, SortMode.priority));
        return board.id();
    }

    private static void assertStateAfterRestart(
            ConfigurableApplicationContext context, long boardId, BoardResponse before) {
        BoardService boards = context.getBean(BoardService.class);

        BoardResponse board = boards.get(boardId);

        assertThat(board.name()).isEqualTo("Restart board");
        assertThat(board.sortMode()).isEqualTo(SortMode.priority);
        assertThat(board.columns())
                .extracting(BoardDtos.ColumnResponse::name, BoardDtos.ColumnResponse::wipLimit)
                .containsExactly(
                        tuple("To Do", 7),
                        tuple("In Progress", 5),
                        tuple("Done", 10));

        BoardDtos.ColumnResponse toDo = board.columns().get(0);
        // Priority view order is high C, medium B, low A; the custom positions
        // C=0, A=1, B=2 were stored before the restart and must come back.
        assertThat(toDo.cards())
                .extracting(CardResponse::title, CardResponse::position)
                .containsExactly(tuple("C", 0), tuple("B", 2), tuple("A", 1));

        BoardDtos.ColumnResponse inProgress = board.columns().get(1);
        assertThat(inProgress.cards()).singleElement().satisfies(card -> {
            assertThat(card.title()).isEqualTo("Blocked");
            assertThat(card.description()).isEqualTo("waiting on review");
            assertThat(card.dueDate()).isEqualTo(LocalDate.of(2026, 12, 20));
            assertThat(card.priority()).isEqualTo(Priority.urgent);
            assertThat(card.position()).isZero();
        });

        assertThat(board.columns().get(2).cards()).isEmpty();

        // The targeted assertions above give readable failures for the key
        // semantics; the full snapshot then covers every other persisted field,
        // including ids and fields added to the DTOs later.
        assertThat(board)
                .as("the board must come back identical after the restart")
                .isEqualTo(before);
    }

    private static long columnId(BoardResponse board, String name) {
        return board.columns().stream()
                .filter(column -> column.name().equals(name))
                .findFirst()
                .orElseThrow()
                .id();
    }
}
