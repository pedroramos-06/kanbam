package com.example.kanban.board;

import com.example.kanban.board.BoardDtos.BoardResponse;
import com.example.kanban.board.BoardDtos.BoardSummary;
import com.example.kanban.board.BoardDtos.ColumnResponse;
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

    public BoardService(BoardRepository boards) {
        this.boards = boards;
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

    private BoardResponse toResponse(Board board) {
        List<ColumnResponse> columns = board.getColumns().stream()
                .map(BoardService::toColumnResponse)
                .toList();
        return new BoardResponse(board.getId(), board.getName(), board.getSortMode(), columns);
    }

    private static ColumnResponse toColumnResponse(BoardColumn column) {
        return new ColumnResponse(column.getId(), column.getName(), column.getWipLimit(), List.of());
    }
}
