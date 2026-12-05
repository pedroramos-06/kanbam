package com.example.kanban.support;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.stream.IntStream;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Asserts invariants I1 and I2 for every column of one board, reading the
 * committed rows directly so the check does not depend on the code under test.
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
