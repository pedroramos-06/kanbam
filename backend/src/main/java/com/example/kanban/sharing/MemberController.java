package com.example.kanban.sharing;

import com.example.kanban.sharing.SharingDtos.AddMemberRequest;
import com.example.kanban.sharing.SharingDtos.MemberResponse;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/boards/{boardId}/members")
public class MemberController {

    private final SharingService sharing;

    public MemberController(SharingService sharing) {
        this.sharing = sharing;
    }

    @GetMapping
    public List<MemberResponse> list(@PathVariable Long boardId) {
        return sharing.listMembers(boardId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public MemberResponse add(
            @PathVariable Long boardId,
            @Valid @RequestBody AddMemberRequest request) {
        return sharing.addMember(boardId, request);
    }

    @DeleteMapping("/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(@PathVariable Long boardId) {
        sharing.leaveBoard(boardId);
    }

    @DeleteMapping("/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@PathVariable Long boardId, @PathVariable Long userId) {
        sharing.removeMember(boardId, userId);
    }
}
