package com.example.kanban.card;

import com.example.kanban.common.validation.StrictEnumDeserializer;
import com.example.kanban.common.validation.StrictIntegerDeserializer;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import tools.jackson.databind.annotation.JsonDeserialize;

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
            @NotNull @JsonDeserialize(using = StrictEnumDeserializer.class) Priority priority) {

        public CreateCardRequest {
            title = title == null ? null : title.trim();
        }
    }

    /**
     * {@code targetIndex} accepts only a JSON integer literal, like the column's
     * {@code wipLimit}: a coerced {@code 1.5} would silently reorder to a
     * different index than the client sent.
     */
    public record MoveCardRequest(
            @NotNull Long targetColumnId,
            @JsonDeserialize(using = StrictIntegerDeserializer.class) Integer targetIndex) {
    }

    /**
     * PATCH replaces all four editable fields, like the column PATCH: a record
     * cannot tell an absent field from a null one. Column and position are not
     * part of it; they change only through {@code move}.
     */
    public record UpdateCardRequest(
            @NotBlank @Size(max = 120, message = "must be between 1 and 120 characters") String title,
            @Size(max = 2000, message = "must be at most 2000 characters") String description,
            LocalDate dueDate,
            @NotNull @JsonDeserialize(using = StrictEnumDeserializer.class) Priority priority) {

        public UpdateCardRequest {
            title = title == null ? null : title.trim();
        }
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
