package com.example.kanban.sharing;

import java.sql.Connection;
import java.sql.SQLException;
import org.h2.api.Trigger;

/**
 * Test-only H2 trigger that fails the insert of the owner membership row, so a
 * create-board test can prove the board and its columns roll back with it.
 */
public class FailOnOwnerMembershipTrigger implements Trigger {

    @Override
    public void fire(Connection connection, Object[] oldRow, Object[] newRow) throws SQLException {
        // newRow is in table column order: board_id, user_id, role.
        if (newRow != null && "owner".equals(newRow[2])) {
            throw new SQLException("forced failure while creating the owner membership");
        }
    }
}
