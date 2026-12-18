package com.example.kanban.sharing;

import java.io.Serializable;
import java.util.Objects;

/** Composite key of {@link BoardMember}: the board id and the user id. */
public class BoardMemberId implements Serializable {

    private Long board;

    private Long user;

    protected BoardMemberId() {
    }

    public BoardMemberId(Long board, Long user) {
        this.board = board;
        this.user = user;
    }

    public Long getBoard() {
        return board;
    }

    public Long getUser() {
        return user;
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) {
            return true;
        }
        if (!(other instanceof BoardMemberId that)) {
            return false;
        }
        return Objects.equals(board, that.board) && Objects.equals(user, that.user);
    }

    @Override
    public int hashCode() {
        return Objects.hash(board, user);
    }
}
