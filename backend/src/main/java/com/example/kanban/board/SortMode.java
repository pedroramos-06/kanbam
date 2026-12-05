package com.example.kanban.board;

/**
 * Sort mode of a board. Constants are lowercase so the name is the exact
 * string used in the database and in JSON.
 */
public enum SortMode {
    custom,
    date,
    priority
}
