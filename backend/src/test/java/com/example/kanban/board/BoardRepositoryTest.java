package com.example.kanban.board;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import com.example.kanban.column.BoardColumn;
import com.example.kanban.user.User;
import com.example.kanban.user.UserRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class BoardRepositoryTest {

    @Autowired
    private BoardRepository boards;

    @Autowired
    private UserRepository users;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EntityManager entityManager;

    @Test
    void persistsABoardWithItsColumnsInCreationOrder() {
        User owner = savedUser();
        Board board = new Board("Sprint board", owner);
        board.addColumn("To Do", 10);
        board.addColumn("In Progress", 3);
        board.addColumn("Done", 10);

        boards.saveAndFlush(board);
        entityManager.clear();

        Board reloaded = boards.findById(board.getId()).orElseThrow();

        assertThat(reloaded.getName()).isEqualTo("Sprint board");
        assertThat(reloaded.getOwner().getId()).isEqualTo(owner.getId());
        assertThat(reloaded.getSortMode()).isEqualTo(SortMode.custom);
        assertThat(reloaded.getColumns())
                .extracting(BoardColumn::getName, BoardColumn::getWipLimit)
                .containsExactly(
                        tuple("To Do", 10),
                        tuple("In Progress", 3),
                        tuple("Done", 10));
        assertThat(reloaded.getColumns()).allSatisfy(column -> {
            assertThat(column.getId()).isNotNull();
            assertThat(column.getBoard().getId()).isEqualTo(reloaded.getId());
        });
    }

    @Test
    void deletingTheBoardRowCascadesToItsColumns() {
        Board board = new Board("Sprint board", savedUser());
        board.addColumn("To Do", 10);
        board.addColumn("Done", 10);
        boards.saveAndFlush(board);
        Long boardId = board.getId();
        entityManager.clear();

        jdbc.update("delete from boards where id = ?", boardId);

        assertThat(columnCount(boardId)).isZero();
    }

    @Test
    void theDatabaseDefaultsSortModeToCustom() {
        Long boardId = insertBoardDirectly();

        assertThat(jdbc.queryForObject(
                        "select sort_mode from boards where id = ?", String.class, boardId))
                .isEqualTo("custom");
    }

    @Test
    void theDatabaseRejectsWipLimitZero() {
        Long boardId = insertBoardDirectly();

        assertThatThrownBy(() -> insertColumnDirectly(boardId, 0))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void theDatabaseRejectsWipLimitHundred() {
        Long boardId = insertBoardDirectly();

        assertThatThrownBy(() -> insertColumnDirectly(boardId, 100))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private int columnCount(Long boardId) {
        return jdbc.queryForObject(
                "select count(*) from board_columns where board_id = ?", Integer.class, boardId);
    }

    private User savedUser() {
        return users.saveAndFlush(new User("brt_owner", "Owner", "$2a$10$hash"));
    }

    private Long insertBoardDirectly() {
        Long ownerId = savedUser().getId();
        jdbc.update("insert into boards (name, owner_id) values (?, ?)", "Raw board", ownerId);
        return jdbc.queryForObject("select max(id) from boards", Long.class);
    }

    private void insertColumnDirectly(Long boardId, int wipLimit) {
        jdbc.update(
                "insert into board_columns (board_id, name, wip_limit) values (?, ?, ?)",
                boardId,
                "Raw column",
                wipLimit);
    }
}
