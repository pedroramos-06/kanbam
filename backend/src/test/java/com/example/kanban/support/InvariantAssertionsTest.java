package com.example.kanban.support;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.example.kanban.board.Board;
import com.example.kanban.board.BoardRepository;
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

    private Long boardWithColumn(int wipLimit) {
        Board board = new Board("Invariant board");
        board.addColumn("Column", wipLimit);
        boards.saveAndFlush(board);
        return board.getId();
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
