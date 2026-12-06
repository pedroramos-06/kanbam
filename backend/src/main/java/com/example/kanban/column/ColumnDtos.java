package com.example.kanban.column;

import com.example.kanban.common.validation.StrictIntegerDeserializer;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.annotation.JsonDeserialize;

/**
 * Request and response records for the columns API. Kept together because they
 * change as one contract.
 */
public final class ColumnDtos {

    private ColumnDtos() {
    }

    public record CreateColumnRequest(
            @NotBlank @Size(max = 40, message = "must be between 1 and 40 characters") String name,
            @NotNull
            @Min(value = 1, message = "must be between 1 and 99")
            @Max(value = 99, message = "must be between 1 and 99")
            @JsonDeserialize(using = StrictIntegerDeserializer.class)
            Integer wipLimit) {

        public CreateColumnRequest {
            name = name == null ? null : name.trim();
        }
    }

    /**
     * PATCH replaces both editable fields, like the card PATCH: a record cannot
     * tell an absent field from a null one.
     */
    public record UpdateColumnRequest(
            @NotBlank @Size(max = 40, message = "must be between 1 and 40 characters") String name,
            @NotNull
            @Min(value = 1, message = "must be between 1 and 99")
            @Max(value = 99, message = "must be between 1 and 99")
            @JsonDeserialize(using = StrictIntegerDeserializer.class)
            Integer wipLimit) {

        public UpdateColumnRequest {
            name = name == null ? null : name.trim();
        }
    }

    public record ColumnResponse(Long id, String name, int wipLimit) {
    }
}
