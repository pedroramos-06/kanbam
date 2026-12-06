package com.example.kanban.card;

import com.example.kanban.column.BoardColumn;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDate;

/**
 * A card. Column and position have no public setters: they may only change
 * through the {@code placement} package (see {@code ArchitectureTest}).
 */
@Entity
@Table(name = "cards")
public class Card {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "column_id", nullable = false)
    private BoardColumn column;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(length = 2000)
    private String description;

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Priority priority;

    @Column(nullable = false)
    private int position;

    protected Card() {
    }

    public Card(
            BoardColumn column,
            String title,
            String description,
            LocalDate dueDate,
            Priority priority,
            int position) {
        this.column = column;
        this.title = title;
        this.description = description;
        this.dueDate = dueDate;
        this.priority = priority;
        this.position = position;
    }

    public Long getId() {
        return id;
    }

    public BoardColumn getColumn() {
        return column;
    }

    public String getTitle() {
        return title;
    }

    public String getDescription() {
        return description;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public Priority getPriority() {
        return priority;
    }

    public int getPosition() {
        return position;
    }

    /**
     * Replaces the editable fields. Column and position are deliberately absent:
     * they change only through {@code placement}.
     */
    public void editDetails(String title, String description, LocalDate dueDate, Priority priority) {
        this.title = title;
        this.description = description;
        this.dueDate = dueDate;
        this.priority = priority;
    }

    public void moveTo(BoardColumn column, int position) {
        this.column = column;
        this.position = position;
    }

    public void reposition(int position) {
        this.position = position;
    }
}
