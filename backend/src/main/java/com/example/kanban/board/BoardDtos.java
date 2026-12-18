package com.example.kanban.board;

import com.example.kanban.card.CardDtos.CardResponse;
import com.example.kanban.common.validation.StrictEnumDeserializer;
import com.example.kanban.sharing.BoardRole;
import com.example.kanban.user.UserDtos.UserSummary;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import tools.jackson.databind.annotation.JsonDeserialize;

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

    /**
     * A partial update: each field is optional, and only the fields present are
     * changed, so a rename in one tab cannot reset a sort mode chosen in
     * another. At least one field is required. A record cannot tell an absent
     * field from a null one, so a null field means "leave it alone".
     */
    public record UpdateBoardRequest(
            @Size(max = 60, message = "must be between 1 and 60 characters") String name,
            @JsonDeserialize(using = StrictEnumDeserializer.class) SortMode sortMode) {

        public UpdateBoardRequest {
            name = name == null ? null : name.trim();
        }
    }

    public record BoardSummary(
            Long id, String name, SortMode sortMode, BoardRole role, UserSummary owner) {
    }

    public record BoardResponse(
            Long id,
            String name,
            SortMode sortMode,
            BoardRole role,
            UserSummary owner,
            List<ColumnResponse> columns) {
    }

    public record ColumnResponse(Long id, String name, int wipLimit, List<CardResponse> cards) {
    }
}
