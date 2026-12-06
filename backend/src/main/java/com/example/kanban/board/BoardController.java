package com.example.kanban.board;

import com.example.kanban.board.BoardDtos.BoardResponse;
import com.example.kanban.board.BoardDtos.BoardSummary;
import com.example.kanban.board.BoardDtos.CreateBoardRequest;
import com.example.kanban.board.BoardDtos.UpdateBoardRequest;
import com.example.kanban.placement.PlacementService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/boards")
public class BoardController {

    private final BoardService boards;

    private final PlacementService placement;

    public BoardController(BoardService boards, PlacementService placement) {
        this.boards = boards;
        this.placement = placement;
    }

    @GetMapping
    public List<BoardSummary> list() {
        return boards.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public BoardResponse create(@Valid @RequestBody CreateBoardRequest request) {
        return boards.create(request.name());
    }

    @GetMapping("/{id}")
    public BoardResponse get(@PathVariable Long id) {
        return boards.get(id);
    }

    @PatchMapping("/{id}")
    public BoardResponse rename(
            @PathVariable Long id,
            @Valid @RequestBody UpdateBoardRequest request) {
        return boards.rename(id, request.name());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        placement.deleteBoard(id);
    }
}
