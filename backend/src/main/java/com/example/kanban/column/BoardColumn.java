package com.example.kanban.column;

import com.example.kanban.board.Board;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * A board column. Named {@code BoardColumn} because {@code Column} clashes
 * with {@link jakarta.persistence.Column}.
 */
@Entity
@Table(name = "board_columns")
public class BoardColumn {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "board_id", nullable = false)
    private Board board;

    @Column(nullable = false, length = 40)
    private String name;

    @Column(name = "wip_limit", nullable = false)
    private int wipLimit;

    protected BoardColumn() {
    }

    public BoardColumn(Board board, String name, int wipLimit) {
        this.board = board;
        this.name = name;
        this.wipLimit = wipLimit;
    }

    public Long getId() {
        return id;
    }

    public Board getBoard() {
        return board;
    }

    public String getName() {
        return name;
    }

    public int getWipLimit() {
        return wipLimit;
    }

    public void rename(String name) {
        this.name = name;
    }

    /**
     * Only {@code placement/} may call this: the limit change is checked
     * against the card count under the column row lock.
     */
    public void changeWipLimit(int wipLimit) {
        this.wipLimit = wipLimit;
    }
}
