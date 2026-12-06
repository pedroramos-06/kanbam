package com.example.kanban.board;

import com.example.kanban.column.BoardColumn;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "boards")
public class Board {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 60)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "sort_mode", nullable = false, length = 16)
    private SortMode sortMode = SortMode.custom;

    @OneToMany(mappedBy = "board", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    private List<BoardColumn> columns = new ArrayList<>();

    protected Board() {
    }

    public Board(String name) {
        this.name = name;
    }

    public BoardColumn addColumn(String name, int wipLimit) {
        BoardColumn column = new BoardColumn(this, name, wipLimit);
        columns.add(column);
        return column;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public void rename(String name) {
        this.name = name;
    }

    public SortMode getSortMode() {
        return sortMode;
    }

    public void changeSortMode(SortMode sortMode) {
        this.sortMode = sortMode;
    }

    public List<BoardColumn> getColumns() {
        return List.copyOf(columns);
    }
}
