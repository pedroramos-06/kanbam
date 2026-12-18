package com.example.kanban.support;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.example.kanban.board.Board;
import com.example.kanban.board.BoardRepository;
import com.example.kanban.user.User;
import com.example.kanban.user.UserRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class InvariantAssertionsTest {

    @Autowired
    private BoardRepository boards;

    @Autowired
    private UserRepository users;

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void passesOnValidData() {
        Long boardId = boardWithColumn(3);
        Long columnId = columnId(boardId);
        insertCard(columnId, 0);
        insertCard(columnId, 1);
        insertCard(columnId, 2);

        assertThatCode(() -> InvariantAssertions.assertInvariants(jdbc, boardId))
                .doesNotThrowAnyException();
    }

    @Test
    void passesOnAColumnWithNoCards() {
        Long boardId = boardWithColumn(3);

        assertThatCode(() -> InvariantAssertions.assertInvariants(jdbc, boardId))
                .doesNotThrowAnyException();
    }

    @Test
    void throwsWhenAColumnHoldsMoreCardsThanItsLimit() {
        Long boardId = boardWithColumn(1);
        Long columnId = columnId(boardId);
        insertCard(columnId, 0);
        insertCard(columnId, 1);

        assertThatThrownBy(() -> InvariantAssertions.assertInvariants(jdbc, boardId))
                .isInstanceOf(AssertionError.class)
                .hasMessageContaining("I1");
    }

    @Test
    void throwsOnAPositionGap() {
        Long boardId = boardWithColumn(3);
        Long columnId = columnId(boardId);
        insertCard(columnId, 0);
        insertCard(columnId, 2);

        assertThatThrownBy(() -> InvariantAssertions.assertInvariants(jdbc, boardId))
                .isInstanceOf(AssertionError.class)
                .hasMessageContaining("I2");
    }

    @Test
    void throwsOnADuplicatePosition() {
        Long boardId = boardWithColumn(3);
        Long columnId = columnId(boardId);
        insertCard(columnId, 0);
        insertCard(columnId, 0);

        assertThatThrownBy(() -> InvariantAssertions.assertInvariants(jdbc, boardId))
                .isInstanceOf(AssertionError.class)
                .hasMessageContaining("I2");
    }

    @Test
    void throwsForAnUnknownBoardId() {
        assertThatThrownBy(() -> InvariantAssertions.assertInvariants(jdbc, 999_999L))
                .isInstanceOf(AssertionError.class)
                .hasMessageContaining("board id may be wrong");
    }

    @Test
    void comparesPositionsPerColumnNotAcrossTheBoard() {
        Board board = new Board("Two column board", savedOwner());
        board.addColumn("First", 3);
        board.addColumn("Second", 3);
        boards.saveAndFlush(board);
        List<Long> columnIds = jdbc.queryForList(
                "select id from board_columns where board_id = ? order by id",
                Long.class,
                board.getId());
        insertCard(columnIds.get(0), 0);
        insertCard(columnIds.get(1), 0);

        assertThatCode(() -> InvariantAssertions.assertInvariants(jdbc, board.getId()))
                .doesNotThrowAnyException();
    }

    private Long boardWithColumn(int wipLimit) {
        Board board = new Board("Invariant board", savedOwner());
        board.addColumn("Column", wipLimit);
        boards.saveAndFlush(board);
        return board.getId();
    }

    private User savedOwner() {
        return users.saveAndFlush(new User("iat_owner", "Owner", "$2a$10$hash"));
    }

    private Long columnId(Long boardId) {
        return jdbc.queryForObject(
                "select id from board_columns where board_id = ?", Long.class, boardId);
    }

    private void insertCard(Long columnId, int position) {
        jdbc.update(
                "insert into cards (column_id, title, priority, position) values (?, ?, ?, ?)",
                columnId,
                "Card",
                "medium",
                position);
    }
}
