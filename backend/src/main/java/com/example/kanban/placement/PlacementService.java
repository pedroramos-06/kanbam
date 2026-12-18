package com.example.kanban.placement;

import com.example.kanban.board.Board;
import com.example.kanban.board.BoardDtos.BoardResponse;
import com.example.kanban.board.BoardRepository;
import com.example.kanban.board.BoardService;
import com.example.kanban.board.SortMode;
import com.example.kanban.card.Card;
import com.example.kanban.card.CardDtos.CardResponse;
import com.example.kanban.card.CardDtos.CreateCardRequest;
import com.example.kanban.card.CardDtos.MoveCardRequest;
import com.example.kanban.card.CardDtos.UpdateCardRequest;
import com.example.kanban.card.CardRepository;
import com.example.kanban.column.BoardColumn;
import com.example.kanban.column.ColumnDtos.ColumnResponse;
import com.example.kanban.column.ColumnDtos.CreateColumnRequest;
import com.example.kanban.column.ColumnDtos.UpdateColumnRequest;
import com.example.kanban.column.ColumnRepository;
import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import com.example.kanban.sharing.BoardAccess;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The only place that changes a card's column or position, a column's card
 * count or limit, or a column's existence: columns are created, renamed,
 * re-limited and deleted here, and a board is deleted here (cascading to its
 * columns and cards), never in a controller. Every operation that
 * touches an existing column locks its row first, in ascending id order; a move
 * locks the board's columns so the card's source column cannot change while it
 * re-indexes. Column creation and board deletion both take the board row lock,
 * so they serialize with each other; deletion then locks the columns.
 */
@Service
public class PlacementService {

    private final ColumnRepository columns;

    private final CardRepository cards;

    private final BoardRepository boardRepository;

    private final BoardService boards;

    private final BoardAccess boardAccess;

    public PlacementService(
            ColumnRepository columns,
            CardRepository cards,
            BoardRepository boardRepository,
            BoardService boards,
            BoardAccess boardAccess) {
        this.columns = columns;
        this.cards = cards;
        this.boardRepository = boardRepository;
        this.boards = boards;
        this.boardAccess = boardAccess;
    }

    @Transactional
    public CardResponse createCard(Long columnId, CreateCardRequest request) {
        BoardColumn column = columns.findByIdForUpdate(columnId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Column " + columnId + " not found"));
        boardAccess.requireMember(column.getBoard().getId());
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

    /**
     * Appends a column to the board. It starts empty, so the limit rules hold
     * without a column lock: no existing column's count changes. The board row
     * lock makes a create racing a board delete serialize behind it, so the
     * insert cannot land on a board that is being removed. Creation order is id
     * order, which puts the new column last.
     */
    @Transactional
    public ColumnResponse createColumn(Long boardId, CreateColumnRequest request) {
        Board board = boardRepository.findByIdForUpdate(boardId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Board " + boardId + " not found"));
        boardAccess.requireOwner(boardId);
        BoardColumn column = board.addColumn(request.name(), request.wipLimit());
        columns.saveAndFlush(column);
        return new ColumnResponse(column.getId(), column.getName(), column.getWipLimit());
    }

    /**
     * Deletes a column and, through the foreign key cascade, its cards. The row
     * lock keeps a concurrent create or move out of the column until the delete
     * commits.
     */
    @Transactional
    public void deleteColumn(Long columnId) {
        BoardColumn column = columns.findByIdForUpdate(columnId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Column " + columnId + " not found"));
        boardAccess.requireOwner(column.getBoard().getId());
        columns.delete(column);
        columns.flush();
    }

    /**
     * Deletes a board and, through the foreign key cascade, its columns and
     * their cards. The board row is locked first, then its columns in ascending
     * id order, so a concurrent delete, rename or column create serializes
     * instead of writing into a board that is going away.
     */
    @Transactional
    public void deleteBoard(Long boardId) {
        Board board = boardRepository.findByIdForUpdate(boardId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Board " + boardId + " not found"));
        boardAccess.requireOwner(boardId);
        columns.findByBoardIdForUpdate(boardId);
        boardRepository.delete(board);
        boardRepository.flush();
    }

    /**
     * Renames a column and changes its WIP limit under the column row lock, so
     * the count cannot change between the check and the write. A new limit
     * equal to the count is allowed; a lower one is refused.
     */
    @Transactional
    public ColumnResponse updateColumn(Long columnId, UpdateColumnRequest request) {
        BoardColumn column = columns.findByIdForUpdate(columnId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Column " + columnId + " not found"));
        boardAccess.requireOwner(column.getBoard().getId());
        int count = Math.toIntExact(cards.countByColumnId(columnId));
        if (request.wipLimit() < count) {
            throw new BusinessException(
                    ErrorCode.LIMIT_BELOW_CARD_COUNT,
                    "Column '" + column.getName() + "' holds " + count
                            + " cards; the WIP limit cannot be lower than " + count + ".",
                    column.getId(),
                    request.wipLimit(),
                    count);
        }
        column.rename(request.name());
        column.changeWipLimit(request.wipLimit());
        columns.flush();
        return new ColumnResponse(column.getId(), column.getName(), column.getWipLimit());
    }

    /**
     * Replaces a card's editable fields. The card row is locked so a concurrent
     * move or delete of the same card serializes instead of updating a row that
     * is gone; column and position are untouched.
     */
    @Transactional
    public CardResponse updateCard(Long cardId, UpdateCardRequest request) {
        Long boardId = cards.findBoardIdByCardId(cardId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Card " + cardId + " not found"));
        boardAccess.requireMember(boardId);
        Card card = cards.findByIdForUpdate(cardId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Card " + cardId + " not found"));
        card.editDetails(request.title(), request.description(), request.dueDate(), request.priority());
        cards.flush();
        return new CardResponse(
                card.getId(),
                card.getTitle(),
                card.getDescription(),
                card.getDueDate(),
                card.getPriority(),
                card.getPosition());
    }

    /**
     * Deletes a card and re-indexes its column to {@code 0..n-1}. The board's
     * columns are locked before the card row, like a move, so the card cannot
     * change columns while it is removed and no concurrent create sees a stale
     * position.
     */
    @Transactional
    public void deleteCard(Long cardId) {
        Long boardId = cards.findBoardIdByCardId(cardId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Card " + cardId + " not found"));
        boardAccess.requireMember(boardId);
        columns.findByBoardIdForUpdate(boardId);
        Card card = cards.findByIdForUpdate(cardId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Card " + cardId + " not found"));
        BoardColumn column = card.getColumn();
        cards.delete(card);
        cards.flush();

        reindex(cards.findByColumnIdOrderByPosition(column.getId()));
        cards.flush();
    }

    @Transactional
    public BoardResponse moveCard(Long cardId, MoveCardRequest request) {
        Long boardId = cards.findBoardIdByCardId(cardId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Card " + cardId + " not found"));
        boardAccess.requireMember(boardId);

        // Lock every column of the board in ascending id order, then the card.
        // The other order deadlocks: a move would hold its card row while it
        // waits for a column, and the column holder re-indexes that same card.
        List<BoardColumn> lockedColumns = columns.findByBoardIdForUpdate(boardId);
        Card card = cards.findByIdForUpdate(cardId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Card " + cardId + " not found"));

        BoardColumn target = lockedColumn(lockedColumns, request.targetColumnId());
        // The sort mode is read without the board row lock. A concurrent
        // PATCH /boards/{id} can therefore flip it between this read and the
        // write, so the move applies the mode it saw. Accepted race: it can
        // leave a cross-column move at a non-bottom custom position, or allow
        // a same-column reorder on a board that is now sorted. It only affects
        // the custom insertion point/order, never I1, I2 or I3.
        SortMode sortMode = card.getColumn().getBoard().getSortMode();
        boolean sorted = sortMode != SortMode.custom;
        if (card.getColumn().getId().equals(target.getId())) {
            if (sorted) {
                throw new BusinessException(
                        ErrorCode.REORDER_NOT_ALLOWED_WHILE_SORTED,
                        "Reordering within a column is not allowed while the board sort mode is '"
                                + sortMode + "'.");
            }
            return reorderCard(card, request, target);
        }

        int targetCount = Math.toIntExact(cards.countByColumnId(target.getId()));
        int targetIndex = resolveTargetIndex(request, targetCount, target, sorted);

        removeFromColumn(card);
        insertIntoColumn(card, target, targetIndex);

        cards.flush();
        return boards.get(boardId);
    }

    /**
     * Reorders a card inside its own column. No WIP check: the count does not
     * change, so this is allowed even in a full column. The final index is
     * {@code targetIndex} in {@code 0..count-1}.
     */
    private BoardResponse reorderCard(Card card, MoveCardRequest request, BoardColumn column) {
        Integer index = request.targetIndex();
        if (index == null) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_FAILED,
                    "targetIndex is required when moving within the same column");
        }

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
     * Returns the requested target column from the board's locked columns, or
     * refuses it: an unknown or cross-board target is a validation error.
     */
    private static BoardColumn lockedColumn(List<BoardColumn> locked, Long columnId) {
        return locked.stream()
                .filter(column -> column.getId().equals(columnId))
                .findFirst()
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.VALIDATION_FAILED,
                        "Column " + columnId + " is not on this board"));
    }

    private int resolveTargetIndex(
            MoveCardRequest request, int targetCount, BoardColumn target, boolean sorted) {
        if (targetCount >= target.getWipLimit()) {
            throw new BusinessException(
                    ErrorCode.WIP_LIMIT_EXCEEDED,
                    "Column '" + target.getName() + "' is full ("
                            + targetCount + "/" + target.getWipLimit() + ").",
                    target.getId(),
                    target.getWipLimit(),
                    targetCount);
        }

        if (sorted) {
            // In a sorted view the target index is a view artefact: the card
            // joins the bottom of the target's custom order, so a stale tab
            // cannot choose a custom insertion point in a column it is not
            // seeing in custom order.
            return targetCount;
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
