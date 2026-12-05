package com.example.kanban.placement;

import com.example.kanban.card.Card;
import com.example.kanban.card.CardDtos.CardResponse;
import com.example.kanban.card.CardDtos.CreateCardRequest;
import com.example.kanban.card.CardRepository;
import com.example.kanban.column.BoardColumn;
import com.example.kanban.column.ColumnRepository;
import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The only place that changes a card's column or position, or a column's card
 * count. Every operation locks the affected column row(s) in ascending id
 * order, re-reads the count, checks, then writes.
 */
@Service
public class PlacementService {

    private final ColumnRepository columns;

    private final CardRepository cards;

    public PlacementService(ColumnRepository columns, CardRepository cards) {
        this.columns = columns;
        this.cards = cards;
    }

    @Transactional
    public CardResponse createCard(Long columnId, CreateCardRequest request) {
        BoardColumn column = columns.findByIdForUpdate(columnId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Column " + columnId + " not found"));
        int count = Math.toIntExact(cards.countByColumnId(columnId));
        if (count >= column.getWipLimit()) {
            throw new BusinessException(
                    ErrorCode.WIP_LIMIT_EXCEEDED,
                    "Column '" + column.getName() + "' is full (" + count + "/" + column.getWipLimit() + ").",
                    column.getId(),
                    column.getWipLimit(),
                    count);
        }
        Card card = new Card(
                column,
                request.title(),
                request.description(),
                request.dueDate(),
                request.priority(),
                count);
        cards.save(card);
        return new CardResponse(
                card.getId(),
                card.getTitle(),
                card.getDescription(),
                card.getDueDate(),
                card.getPriority(),
                card.getPosition());
    }
}
