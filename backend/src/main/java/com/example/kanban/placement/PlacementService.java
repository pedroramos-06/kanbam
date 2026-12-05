package com.example.kanban.placement;

import com.example.kanban.board.BoardDtos.BoardResponse;
import com.example.kanban.board.BoardService;
import com.example.kanban.card.Card;
import com.example.kanban.card.CardDtos.CardResponse;
import com.example.kanban.card.CardDtos.CreateCardRequest;
import com.example.kanban.card.CardDtos.MoveCardRequest;
import com.example.kanban.card.CardRepository;
import com.example.kanban.column.BoardColumn;
import com.example.kanban.column.ColumnRepository;
import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import java.util.List;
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

    private final BoardService boards;

    public PlacementService(ColumnRepository columns, CardRepository cards, BoardService boards) {
        this.columns = columns;
        this.cards = cards;
        this.boards = boards;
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

    @Transactional
    public BoardResponse moveCard(Long cardId, MoveCardRequest request) {
        // Lock the card first: it serializes concurrent moves of the same card
        // and guarantees the source column read below is current. Columns are
        // locked afterwards in ascending id order. Lock order is card -> columns.
        Card card = cards.findByIdForUpdate(cardId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Card " + cardId + " not found"));
        Long sourceId = card.getColumn().getId();
        Long targetId = request.targetColumnId();
        if (sourceId.equals(targetId)) {
            return reorderCard(card, request);
        }

        BoardColumn target = lockForMove(sourceId, targetId);
        if (!card.getColumn().getBoard().getId().equals(target.getBoard().getId())) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_FAILED, "A card cannot move to another board");
        }

        int targetCount = Math.toIntExact(cards.countByColumnId(targetId));
        int targetIndex = resolveTargetIndex(request, targetCount, target);

        removeFromColumn(card);
        insertIntoColumn(card, target, targetIndex);

        cards.flush();
        return boards.get(target.getBoard().getId());
    }

    /**
     * Reorders a card inside its own column. No WIP check: the count does not
     * change, so this is allowed even in a full column. The final index is
     * {@code targetIndex} in {@code 0..count-1}.
     */
    private BoardResponse reorderCard(Card card, MoveCardRequest request) {
        Integer index = request.targetIndex();
        if (index == null) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_FAILED,
                    "targetIndex is required when moving within the same column");
        }

        BoardColumn column = lock(card.getColumn().getId(), ErrorCode.NOT_FOUND);
        int count = Math.toIntExact(cards.countByColumnId(column.getId()));
        if (index < 0 || index >= count) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_FAILED,
                    "targetIndex must be between 0 and " + (count - 1));
        }

        List<Card> ordered = cards.findByColumnIdOrderByPosition(column.getId());
        ordered.removeIf(candidate -> candidate.getId().equals(card.getId()));
        ordered.add(index, card);
        reindex(ordered);

        cards.flush();
        return boards.get(column.getBoard().getId());
    }

    /**
     * Locks the affected column rows in ascending id order and returns the
     * locked target column.
     */
    private BoardColumn lockForMove(Long sourceId, Long targetId) {
        if (sourceId < targetId) {
            lock(sourceId, ErrorCode.NOT_FOUND);
            return lock(targetId, ErrorCode.VALIDATION_FAILED);
        }
        BoardColumn target = lock(targetId, ErrorCode.VALIDATION_FAILED);
        lock(sourceId, ErrorCode.NOT_FOUND);
        return target;
    }

    private BoardColumn lock(Long columnId, ErrorCode errorCode) {
        return columns.findByIdForUpdate(columnId)
                .orElseThrow(() -> new BusinessException(
                        errorCode, "Column " + columnId + " not found"));
    }

    private int resolveTargetIndex(
            MoveCardRequest request, int targetCount, BoardColumn target) {
        if (targetCount >= target.getWipLimit()) {
            throw new BusinessException(
                    ErrorCode.WIP_LIMIT_EXCEEDED,
                    "Column '" + target.getName() + "' is full ("
                            + targetCount + "/" + target.getWipLimit() + ").",
                    target.getId(),
                    target.getWipLimit(),
                    targetCount);
        }

        Integer index = request.targetIndex();
        int resolved = index == null ? targetCount : index;
        if (resolved < 0 || resolved > targetCount) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_FAILED,
                    "targetIndex must be between 0 and " + targetCount);
        }
        return resolved;
    }

    private void removeFromColumn(Card card) {
        List<Card> remaining = cards.findByColumnIdOrderByPosition(card.getColumn().getId());
        remaining.removeIf(candidate -> candidate.getId().equals(card.getId()));
        reindex(remaining);
    }

    /**
     * Re-numbers the cards to positions {@code 0..n-1} in list order, restoring
     * I2. Callers pass the cards in the order they should appear.
     */
    private static void reindex(List<Card> ordered) {
        for (int position = 0; position < ordered.size(); position++) {
            ordered.get(position).reposition(position);
        }
    }

    private void insertIntoColumn(Card card, BoardColumn target, int targetIndex) {
        List<Card> existing = cards.findByColumnIdOrderByPosition(target.getId());
        for (Card candidate : existing) {
            if (candidate.getPosition() >= targetIndex) {
                candidate.reposition(candidate.getPosition() + 1);
            }
        }
        card.moveTo(target, targetIndex);
    }
}
