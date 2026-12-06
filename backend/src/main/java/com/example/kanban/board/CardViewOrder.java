package com.example.kanban.board;

import com.example.kanban.card.Card;
import java.util.Comparator;

/**
 * Pure view comparators. Sorting is only a view: {@code custom} orders by
 * {@code position}, while {@code date} and {@code priority} read it only as a
 * tie-breaker, so the stored custom order is never modified.
 */
public final class CardViewOrder {

    private static final Comparator<Card> BY_DATE = Comparator
            .comparing(Card::getDueDate, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparingInt(Card::getPosition);

    /** Enum order is low, medium, high, urgent, so reversed puts urgent first. */
    private static final Comparator<Card> BY_PRIORITY = Comparator
            .comparing(Card::getPriority, Comparator.reverseOrder())
            .thenComparingInt(Card::getPosition);

    private CardViewOrder() {
    }

    public static Comparator<Card> comparator(SortMode mode) {
        return switch (mode) {
            case custom -> Comparator.comparingInt(Card::getPosition);
            case date -> BY_DATE;
            case priority -> BY_PRIORITY;
        };
    }
}
