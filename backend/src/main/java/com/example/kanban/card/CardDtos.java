package com.example.kanban.card;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * Request and response records for the cards API. Kept together because they
 * change as one contract.
 */
public final class CardDtos {

    private CardDtos() {
    }

    public record CreateCardRequest(
            @NotBlank @Size(max = 120, message = "must be between 1 and 120 characters") String title,
            @Size(max = 2000, message = "must be at most 2000 characters") String description,
            LocalDate dueDate,
            @NotNull Priority priority) {

        public CreateCardRequest {
            title = title == null ? null : title.trim();
        }
    }

    public record MoveCardRequest(
            @NotNull Long targetColumnId,
            Integer targetIndex) {
    }

    public record CardResponse(
            Long id,
            String title,
            String description,
            LocalDate dueDate,
            Priority priority,
            int position) {
    }
}
