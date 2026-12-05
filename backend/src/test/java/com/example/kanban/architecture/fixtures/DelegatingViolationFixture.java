package com.example.kanban.architecture.fixtures;

/** Test fixture: an outside class calling a delegating mutator. */
public class DelegatingViolationFixture {

    void violate(DelegatingCardFixture card) {
        card.moveTo(1);
    }
}
