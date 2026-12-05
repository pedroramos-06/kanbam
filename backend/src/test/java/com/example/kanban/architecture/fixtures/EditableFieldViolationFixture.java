package com.example.kanban.architecture.fixtures;

import java.time.LocalDate;

/** Test fixture: an outside class writing only editable fields. */
public class EditableFieldViolationFixture {

    void edit(DelegatingCardFixture card) {
        card.edit("new title", "new description", LocalDate.of(2026, 1, 1), "medium");
    }
}
