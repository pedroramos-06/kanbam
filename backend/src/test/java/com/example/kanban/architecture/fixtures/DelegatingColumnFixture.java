package com.example.kanban.architecture.fixtures;

/**
 * Test fixture standing in for {@code BoardColumn}: {@code changeLimit}
 * delegates the protected write to a private helper.
 */
public class DelegatingColumnFixture {

    private int wipLimit;

    public void changeLimit(int newLimit) {
        applyLimit(newLimit);
    }

    private void applyLimit(int newLimit) {
        this.wipLimit = newLimit;
    }
}
