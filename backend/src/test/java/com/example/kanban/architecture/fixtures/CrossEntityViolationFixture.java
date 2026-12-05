package com.example.kanban.architecture.fixtures;

/**
 * Test fixture: a card-like class changing a column's limit. The caller and the
 * target are different classes, so the self-call exclusion must not hide it.
 */
public class CrossEntityViolationFixture {

    void raiseLimit(DelegatingColumnFixture column) {
        column.changeLimit(5);
    }
}
