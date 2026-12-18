package com.example.kanban.sharing;

import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import com.example.kanban.user.CurrentUser;
import java.util.Optional;
import org.springframework.stereotype.Component;

/**
 * The single authorization gate for board-scoped operations: resolves the
 * current user's role on a board and enforces membership or ownership. Used by
 * {@code BoardService} and {@code PlacementService} after the target resource
 * has been found, so an unknown resource stays a 404 and a known one refused
 * for a non-member is a 403.
 */
@Component
public class BoardAccess {

    private final BoardMemberRepository members;

    private final CurrentUser currentUser;

    public BoardAccess(BoardMemberRepository members, CurrentUser currentUser) {
        this.members = members;
        this.currentUser = currentUser;
    }

    /** The user's role on the board, or empty when they are not a member. */
    public Optional<BoardRole> findRole(Long boardId, Long userId) {
        return members.findRole(boardId, userId);
    }

    /** Requires that the current user is the owner or a member of the board and returns their role. */
    public BoardRole requireMember(Long boardId) {
        Long userId = currentUser.requireId();
        return findRole(boardId, userId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.FORBIDDEN, "You do not have access to this board"));
    }

    /** Requires that the current user is the owner of the board. */
    public void requireOwner(Long boardId) {
        if (requireMember(boardId) != BoardRole.owner) {
            throw new BusinessException(
                    ErrorCode.FORBIDDEN, "Only the board owner can perform this action");
        }
    }
}
