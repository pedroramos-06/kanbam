package com.example.kanban.sharing;

import com.example.kanban.user.UserDtos;
import com.example.kanban.user.UserDtos.UserSummary;
import jakarta.validation.constraints.NotNull;

/**
 * Request and response records for the member management API. Kept together
 * because they change as one contract.
 */
public final class SharingDtos {

    private SharingDtos() {
    }

    public record AddMemberRequest(@NotNull Long userId) {
    }

    public record MemberResponse(
            Long userId, String username, String displayName, String avatarUrl, BoardRole role) {

        static MemberResponse from(BoardMember member) {
            UserSummary user = UserDtos.toSummary(member.getUser());
            return new MemberResponse(
                    user.id(),
                    user.username(),
                    user.displayName(),
                    user.avatarUrl(),
                    member.getRole());
        }
    }
}
