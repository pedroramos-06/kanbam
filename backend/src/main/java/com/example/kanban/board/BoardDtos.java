package com.example.kanban.board;

import com.example.kanban.card.CardDtos.CardResponse;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Request and response records for the boards API. Kept together because they
 * change as one contract.
 */
public final class BoardDtos {

    private BoardDtos() {
    }

    public record CreateBoardRequest(
            @NotBlank @Size(max = 60, message = "must be between 1 and 60 characters") String name) {

        public CreateBoardRequest {
            name = name == null ? null : name.trim();
        }
    }

    public record UpdateBoardRequest(
            @NotBlank @Size(max = 60, message = "must be between 1 and 60 characters") String name) {

        public UpdateBoardRequest {
            name = name == null ? null : name.trim();
        }
    }

    public record BoardSummary(Long id, String name, SortMode sortMode) {
    }

    public record BoardResponse(Long id, String name, SortMode sortMode, List<ColumnResponse> columns) {
    }

    public record ColumnResponse(Long id, String name, int wipLimit, List<CardResponse> cards) {
    }
}
