package com.example.kanban.user;

import com.example.kanban.user.AvatarStorage.StoredAvatar;
import com.example.kanban.user.UserDtos.UpdateProfileRequest;
import com.example.kanban.user.UserDtos.UserResponse;
import com.example.kanban.user.UserDtos.UserSummary;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService users;

    public UserController(UserService users) {
        this.users = users;
    }

    @PatchMapping("/me")
    public UserResponse updateMe(@Valid @RequestBody UpdateProfileRequest request) {
        return users.updateProfile(request);
    }

    @PutMapping(value = "/me/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public UserResponse uploadAvatar(@RequestPart("file") MultipartFile file) {
        return users.uploadAvatar(file);
    }

    @DeleteMapping("/me/avatar")
    public UserResponse removeAvatar() {
        return users.removeAvatar();
    }

    @GetMapping
    public List<UserSummary> list() {
        return users.listUsers();
    }

    @GetMapping("/{id}/avatar")
    public ResponseEntity<byte[]> avatar(@PathVariable Long id) {
        StoredAvatar avatar = users.avatar(id);
        return ResponseEntity.ok()
                .contentType(avatar.mediaType())
                .body(avatar.content());
    }
}
