package com.example.kanban.sharing;

import com.example.kanban.board.Board;
import com.example.kanban.board.BoardRepository;
import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import com.example.kanban.sharing.SharingDtos.AddMemberRequest;
import com.example.kanban.sharing.SharingDtos.MemberResponse;
import com.example.kanban.user.CurrentUser;
import com.example.kanban.user.User;
import com.example.kanban.user.UserRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Member management: list, add, remove and leave. The board is checked first so
 * an unknown board stays a 404, then {@link BoardAccess} enforces the role
 * matrix. Membership changes never touch columns, cards or WIP limits.
 */
@Service
public class SharingService {

    private final BoardRepository boards;

    private final BoardMemberRepository members;

    private final UserRepository users;

    private final BoardAccess boardAccess;

    private final CurrentUser currentUser;

    public SharingService(
            BoardRepository boards,
            BoardMemberRepository members,
            UserRepository users,
            BoardAccess boardAccess,
            CurrentUser currentUser) {
        this.boards = boards;
        this.members = members;
        this.users = users;
        this.boardAccess = boardAccess;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public List<MemberResponse> listMembers(Long boardId) {
        requireBoard(boardId);
        boardAccess.requireMember(boardId);
        return members.findByBoardIdOrdered(boardId).stream()
                .map(MemberResponse::from)
                .toList();
    }

    @Transactional
    public MemberResponse addMember(Long boardId, AddMemberRequest request) {
        Board board = requireBoard(boardId);
        boardAccess.requireOwner(boardId);
        User user = users.findById(request.userId())
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.VALIDATION_FAILED, "User " + request.userId() + " does not exist"));
        if (members.findByBoardIdAndUserId(boardId, user.getId()).isPresent()) {
            throw new BusinessException(
                    ErrorCode.ALREADY_MEMBER, "User is already a member of this board");
        }
        BoardMember saved = members.save(new BoardMember(board, user, BoardRole.member));
        return MemberResponse.from(saved);
    }

    @Transactional
    public void removeMember(Long boardId, Long userId) {
        requireBoard(boardId);
        boardAccess.requireOwner(boardId);
        BoardMember membership = members.findByBoardIdAndUserId(boardId, userId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND,
                        "User " + userId + " is not a member of board " + boardId));
        if (membership.getRole() == BoardRole.owner) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_FAILED, "The board owner cannot be removed");
        }
        members.deleteMember(boardId, userId);
    }

    @Transactional
    public void leaveBoard(Long boardId) {
        requireBoard(boardId);
        if (boardAccess.requireMember(boardId) == BoardRole.owner) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_FAILED, "The board owner cannot leave the board");
        }
        members.deleteMember(boardId, currentUser.requireId());
    }

    private Board requireBoard(Long boardId) {
        return boards.findById(boardId)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.NOT_FOUND, "Board " + boardId + " not found"));
    }
}
