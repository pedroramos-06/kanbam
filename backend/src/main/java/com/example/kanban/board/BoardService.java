package com.example.kanban.board;

import com.example.kanban.board.BoardDtos.BoardResponse;
import com.example.kanban.board.BoardDtos.BoardSummary;
import com.example.kanban.board.BoardDtos.ColumnResponse;
import com.example.kanban.card.Card;
import com.example.kanban.card.CardDtos.CardResponse;
import com.example.kanban.card.CardRepository;
import com.example.kanban.column.BoardColumn;
import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BoardService {

    private final BoardRepository boards;

    private final CardRepository cards;

    public BoardService(BoardRepository boards, CardRepository cards) {
        this.boards = boards;
        this.cards = cards;
    }

    @Transactional
    public BoardResponse create(String name) {
        Board board = new Board(name);
        board.addColumn("To Do", 10);
        board.addColumn("In Progress", 3);
        board.addColumn("Done", 10);
        return toResponse(boards.saveAndFlush(board));
    }

    @Transactional(readOnly = true)
    public List<BoardSummary> list() {
        return boards.findAll(Sort.by("id")).stream()
                .map(board -> new BoardSummary(board.getId(), board.getName(), board.getSortMode()))
                .toList();
    }

    @Transactional(readOnly = true)
    public BoardResponse get(Long id) {
        Board board = boards.findById(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Board " + id + " not found"));
        return toResponse(board);
    }

    /**
     * Renames a board. This has no WIP effect, so it does not go through
     * {@code placement/}; the columns and their cards are untouched. The board
     * row lock makes a rename racing a delete see a clean 404 instead of
     * updating a row another transaction already removed.
     */
    @Transactional
    public BoardResponse rename(Long id, String name) {
        Board board = boards.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Board " + id + " not found"));
        board.rename(name);
        boards.flush();
        return toResponse(board);
    }

    private BoardResponse toResponse(Board board) {
        List<ColumnResponse> columns = board.getColumns().stream()
                .map(this::toColumnResponse)
                .toList();
        return new BoardResponse(board.getId(), board.getName(), board.getSortMode(), columns);
    }

    private ColumnResponse toColumnResponse(BoardColumn column) {
        List<CardResponse> cardsInColumn = cards.findByColumnIdOrderByPosition(column.getId()).stream()
                .map(BoardService::toCardResponse)
                .toList();
        return new ColumnResponse(column.getId(), column.getName(), column.getWipLimit(), cardsInColumn);
    }

    private static CardResponse toCardResponse(Card card) {
        return new CardResponse(
                card.getId(),
                card.getTitle(),
                card.getDescription(),
                card.getDueDate(),
                card.getPriority(),
                card.getPosition());
    }
}
