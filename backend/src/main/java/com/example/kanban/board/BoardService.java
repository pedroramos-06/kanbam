package com.example.kanban.board;

import com.example.kanban.board.BoardDtos.BoardResponse;
import com.example.kanban.board.BoardDtos.BoardSummary;
import com.example.kanban.board.BoardDtos.ColumnResponse;
import com.example.kanban.board.BoardDtos.UpdateBoardRequest;
import com.example.kanban.card.Card;
import com.example.kanban.card.CardDtos.CardResponse;
import com.example.kanban.card.CardRepository;
import com.example.kanban.column.BoardColumn;
import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import com.example.kanban.sharing.BoardMember;
import com.example.kanban.sharing.BoardMemberRepository;
import com.example.kanban.sharing.BoardRole;
import com.example.kanban.user.CurrentUser;
import com.example.kanban.user.User;
import com.example.kanban.user.UserDtos;
import com.example.kanban.user.UserRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BoardService {

    private final BoardRepository boards;

    private final CardRepository cards;

    private final CurrentUser currentUser;

    private final UserRepository users;

    private final BoardMemberRepository members;

    public BoardService(
            BoardRepository boards,
            CardRepository cards,
            CurrentUser currentUser,
            UserRepository users,
            BoardMemberRepository members) {
        this.boards = boards;
        this.cards = cards;
        this.currentUser = currentUser;
        this.users = users;
        this.members = members;
    }

    @Transactional
    public BoardResponse create(String name) {
        User owner = users.getReferenceById(currentUser.requireId());
        Board board = new Board(name, owner);
        board.addColumn("To Do", 10);
        board.addColumn("In Progress", 3);
        board.addColumn("Done", 10);
        boards.saveAndFlush(board);
        members.save(new BoardMember(board, owner, BoardRole.owner));
        boards.flush();
        return toResponse(board, BoardRole.owner);
    }

    @Transactional(readOnly = true)
    public List<BoardSummary> list() {
        return members.findByUserIdOrdered(currentUser.requireId()).stream()
                .map(member -> {
                    Board board = member.getBoard();
                    return new BoardSummary(
                            board.getId(),
                            board.getName(),
                            board.getSortMode(),
                            member.getRole(),
                            UserDtos.toSummary(board.getOwner()));
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public BoardResponse get(Long id) {
        Board board = boards.findById(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Board " + id + " not found"));
        return toResponse(board, requireRole(board.getId()));
    }

    /**
     * Applies a partial update: only the fields present are changed, so a
     * rename does not reset a sort mode chosen in another tab, and vice versa.
     * This has no WIP effect, so it does not go through {@code placement/}; the
     * columns, their cards and every custom position are untouched. The board
     * row lock makes an update racing a delete see a clean 404 instead of
     * updating a row another transaction already removed.
     */
    @Transactional
    public BoardResponse update(Long id, UpdateBoardRequest request) {
        if (request.name() == null && request.sortMode() == null) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_FAILED, "Provide a name or a sortMode");
        }
        if (request.name() != null && request.name().isBlank()) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_FAILED, "name must be between 1 and 60 characters");
        }
        Board board = boards.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Board " + id + " not found"));
        BoardRole role = requireRole(board.getId());
        if (request.name() != null) {
            board.rename(request.name());
        }
        if (request.sortMode() != null) {
            board.changeSortMode(request.sortMode());
        }
        boards.flush();
        return toResponse(board, role);
    }

    private BoardRole requireRole(Long boardId) {
        Long userId = currentUser.requireId();
        return members.findByBoardIdAndUserId(boardId, userId)
                .map(BoardMember::getRole)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.FORBIDDEN, "You do not have access to this board"));
    }

    private BoardResponse toResponse(Board board, BoardRole role) {
        SortMode sortMode = board.getSortMode();
        List<ColumnResponse> columns = board.getColumns().stream()
                .map(column -> toColumnResponse(column, sortMode))
                .toList();
        return new BoardResponse(
                board.getId(),
                board.getName(),
                sortMode,
                role,
                UserDtos.toSummary(board.getOwner()),
                columns);
    }

    private ColumnResponse toColumnResponse(BoardColumn column, SortMode sortMode) {
        List<CardResponse> cardsInColumn = cards.findByColumnIdOrderByPosition(column.getId()).stream()
                .sorted(CardViewOrder.comparator(sortMode))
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
