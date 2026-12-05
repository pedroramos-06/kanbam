package com.example.kanban.architecture.fixtures;

import java.time.LocalDate;

/**
 * Test fixture standing in for {@code Card}: {@code moveTo} delegates the
 * protected write to a private helper, and {@code edit} only touches the
 * editable fields (title, description, due date, priority).
 */
public class DelegatingCardFixture {

    private int position;

    private String title;

    private String description;

    private LocalDate dueDate;

    private String priority;

    public void moveTo(int newPosition) {
        apply(newPosition);
    }

    private void apply(int newPosition) {
        this.position = newPosition;
    }

    public void edit(String newTitle, String newDescription, LocalDate newDueDate, String newPriority) {
        this.title = newTitle;
        this.description = newDescription;
        this.dueDate = newDueDate;
        this.priority = newPriority;
    }
}
