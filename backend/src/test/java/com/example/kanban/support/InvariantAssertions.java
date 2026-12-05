package com.example.kanban.support;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.stream.IntStream;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Asserts invariants I1 and I2 for every column of one board, reading the
 * rows through JDBC so the check does not depend on the code under test.
 *
 * <p><strong>Call it outside a test transaction, or flush first.</strong>
 * JDBC bypasses the JPA persistence context, so writes that Hibernate has not
 * flushed yet are invisible to these queries and the check would pass on stale
 * state. Callers inside a {@code @Transactional} test must
 * {@code entityManager.flush()} before calling.
 *
 * <ul>
 *   <li>I1: for every column, {@code cardCount <= wipLimit}.</li>
 *   <li>I2: positions in a column are exactly {@code 0..n-1}, no gaps and no
 *       duplicates (0 = top).</li>
 * </ul>
 */
public final class InvariantAssertions {

    private InvariantAssertions() {
    }

    public static void assertInvariants(JdbcTemplate jdbc, long boardId) {
        List<Column> columns = jdbc.query(
                "select id, name, wip_limit from board_columns where board_id = ? order by id",
                (rs, rowNum) -> new Column(
                        rs.getLong("id"),
                        rs.getString("name"),
                        rs.getInt("wip_limit")),
                boardId);

        assertThat(columns)
                .as("board %d has no columns; the board id may be wrong", boardId)
                .isNotEmpty();

        for (Column column : columns) {
            List<Integer> positions = jdbc.queryForList(
                    "select position from cards where column_id = ? order by position",
                    Integer.class,
                    column.id());

            assertThat(positions.size())
                    .as("I1: column '%s' holds %d cards, limit %d",
                            column.name(), positions.size(), column.wipLimit())
                    .isLessThanOrEqualTo(column.wipLimit());

            assertThat(positions)
                    .as("I2: column '%s' positions must be exactly 0..n-1", column.name())
                    .containsExactlyElementsOf(IntStream.range(0, positions.size()).boxed().toList());
        }
    }

    private record Column(long id, String name, int wipLimit) {
    }
}
