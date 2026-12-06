package com.example.kanban.column;

import com.example.kanban.column.ColumnDtos.ColumnResponse;
import com.example.kanban.column.ColumnDtos.CreateColumnRequest;
import com.example.kanban.column.ColumnDtos.UpdateColumnRequest;
import com.example.kanban.placement.PlacementService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class ColumnController {

    private final PlacementService placement;

    public ColumnController(PlacementService placement) {
        this.placement = placement;
    }

    @PostMapping("/boards/{boardId}/columns")
    @ResponseStatus(HttpStatus.CREATED)
    public ColumnResponse create(
            @PathVariable Long boardId,
            @Valid @RequestBody CreateColumnRequest request) {
        return placement.createColumn(boardId, request);
    }

    @PatchMapping("/columns/{id}")
    public ColumnResponse update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateColumnRequest request) {
        return placement.updateColumn(id, request);
    }

    @DeleteMapping("/columns/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        placement.deleteColumn(id);
    }
}
