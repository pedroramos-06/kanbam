package com.example.kanban.board;

import java.sql.Connection;
import java.sql.SQLException;
import org.h2.api.Trigger;

/**
 * Test-only H2 trigger that fails the insert of the third default column
 * ({@code Done}), so a create-board test can prove the whole operation rolls
 * back.
 */
public class FailOnDoneTrigger implements Trigger {

    @Override
    public void fire(Connection connection, Object[] oldRow, Object[] newRow) throws SQLException {
        // newRow is in table column order: id, board_id, name, wip_limit.
        if (newRow != null && "Done".equals(newRow[2])) {
            throw new SQLException("forced failure while creating the third column");
        }
    }
}
