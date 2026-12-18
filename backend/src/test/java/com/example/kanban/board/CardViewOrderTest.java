package com.example.kanban.board;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.kanban.card.Card;
import com.example.kanban.card.Priority;
import com.example.kanban.column.BoardColumn;
import com.example.kanban.user.User;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The view comparators are pure: they order cards for display and never touch
 * the custom {@code position} they read for tie-breaking.
 */
class CardViewOrderTest {

    private static final BoardColumn COLUMN = new Board(
                    "Board", new User("owner", "Owner", "$2a$10$hash"))
            .addColumn("Column", 10);

    @Test
    void customOrdersByPosition() {
        Card third = card("third", null, Priority.low, 2);
        Card first = card("first", null, Priority.urgent, 0);
        Card second = card("second", null, Priority.medium, 1);

        assertThat(sorted(SortMode.custom, third, first, second))
                .extracting(Card::getTitle)
                .containsExactly("first", "second", "third");
    }

    @Test
    void dateOrdersByDueDateAscendingWithNoDateLast() {
        Card later = card("later", LocalDate.of(2026, 12, 20), Priority.low, 0);
        Card noDate = card("no date", null, Priority.urgent, 1);
        Card earlier = card("earlier", LocalDate.of(2026, 12, 10), Priority.low, 2);

        assertThat(sorted(SortMode.date, later, noDate, earlier))
                .extracting(Card::getTitle)
                .containsExactly("earlier", "later", "no date");
    }

    @Test
    void dateBreaksTiesByCustomPosition() {
        LocalDate due = LocalDate.of(2026, 12, 15);
        Card second = card("second", due, Priority.low, 1);
        Card first = card("first", due, Priority.urgent, 0);

        assertThat(sorted(SortMode.date, second, first))
                .extracting(Card::getTitle)
                .containsExactly("first", "second");
    }

    @Test
    void priorityOrdersUrgentHighMediumLow() {
        Card low = card("low", null, Priority.low, 0);
        Card urgent = card("urgent", null, Priority.urgent, 1);
        Card medium = card("medium", null, Priority.medium, 2);
        Card high = card("high", null, Priority.high, 3);

        assertThat(sorted(SortMode.priority, low, urgent, medium, high))
                .extracting(Card::getTitle)
                .containsExactly("urgent", "high", "medium", "low");
    }

    @Test
    void priorityBreaksTiesByCustomPosition() {
        Card second = card("second", null, Priority.high, 1);
        Card first = card("first", null, Priority.high, 0);

        assertThat(sorted(SortMode.priority, second, first))
                .extracting(Card::getTitle)
                .containsExactly("first", "second");
    }

    private static List<Card> sorted(SortMode mode, Card... cards) {
        return Arrays.stream(cards).sorted(CardViewOrder.comparator(mode)).toList();
    }

    private static Card card(String title, LocalDate dueDate, Priority priority, int position) {
        return new Card(COLUMN, title, null, dueDate, priority, position);
    }
}
