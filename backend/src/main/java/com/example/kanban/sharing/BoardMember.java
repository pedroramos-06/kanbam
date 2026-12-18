package com.example.kanban.sharing;

import com.example.kanban.board.Board;
import com.example.kanban.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.Objects;

/**
 * A user's membership on a board. The row is created once and its role never
 * changes; the owner's row is protected from removal at the repository.
 */
@Entity
@Table(name = "board_members")
@IdClass(BoardMemberId.class)
public class BoardMember {

    @Id
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "board_id", nullable = false)
    private Board board;

    @Id
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private BoardRole role;

    protected BoardMember() {
    }

    public BoardMember(Board board, User user, BoardRole role) {
        this.board = Objects.requireNonNull(board, "board");
        this.user = Objects.requireNonNull(user, "user");
        this.role = Objects.requireNonNull(role, "role");
    }

    public Board getBoard() {
        return board;
    }

    public User getUser() {
        return user;
    }

    public BoardRole getRole() {
        return role;
    }
}
