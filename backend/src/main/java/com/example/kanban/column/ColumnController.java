package com.example.kanban.column;

import com.example.kanban.column.ColumnDtos.ColumnResponse;
import com.example.kanban.column.ColumnDtos.UpdateColumnRequest;
import com.example.kanban.placement.PlacementService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class ColumnController {

    private final PlacementService placement;

    public ColumnController(PlacementService placement) {
        this.placement = placement;
    }

    @PatchMapping("/columns/{id}")
    public ColumnResponse update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateColumnRequest request) {
        return placement.updateColumn(id, request);
    }
}
