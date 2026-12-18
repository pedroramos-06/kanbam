package com.example.kanban.user;

import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import com.example.kanban.user.AvatarStorage.StoredAvatar;
import com.example.kanban.user.UserDtos.UpdateProfileRequest;
import com.example.kanban.user.UserDtos.UserResponse;
import com.example.kanban.user.UserDtos.UserSummary;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * Profile, avatar and user-list operations. Current-user endpoints resolve the
 * authenticated id through {@link CurrentUser}; every response is mapped to a
 * DTO that never carries the password hash or avatar key.
 */
@Service
public class UserService {

    private final UserRepository users;

    private final CurrentUser currentUser;

    private final AvatarStorage avatarStorage;

    public UserService(UserRepository users, CurrentUser currentUser, AvatarStorage avatarStorage) {
        this.users = users;
        this.currentUser = currentUser;
        this.avatarStorage = avatarStorage;
    }

    @Transactional
    public UserResponse updateProfile(UpdateProfileRequest request) {
        User user = requireCurrentUser();
        user.changeDisplayName(request.displayName());
        users.flush();
        return UserDtos.toResponse(user);
    }

    /**
     * Validates and writes the new file before touching the database. A
     * rejected upload leaves the old avatar untouched; a successful replace
     * deletes the previous file only after the new key is flushed.
     */
    @Transactional
    public UserResponse uploadAvatar(MultipartFile file) {
        User user = requireCurrentUser();
        String newKey = avatarStorage.store(file);
        String oldKey = user.getAvatarKey();
        user.changeAvatarKey(newKey);
        users.flush();
        if (oldKey != null) {
            avatarStorage.delete(oldKey);
        }
        return UserDtos.toResponse(user);
    }

    @Transactional
    public UserResponse removeAvatar() {
        User user = requireCurrentUser();
        String oldKey = user.getAvatarKey();
        user.changeAvatarKey(null);
        users.flush();
        if (oldKey != null) {
            avatarStorage.delete(oldKey);
        }
        return UserDtos.toResponse(user);
    }

    @Transactional(readOnly = true)
    public List<UserSummary> listUsers() {
        return users.findAllByOrderByDisplayNameAscIdAsc().stream()
                .map(UserDtos::toSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public StoredAvatar avatar(Long userId) {
        User user = users.findById(userId)
                .orElseThrow(UserService::avatarNotFound);
        if (user.getAvatarKey() == null) {
            throw avatarNotFound();
        }
        return avatarStorage.load(user.getAvatarKey())
                .orElseThrow(UserService::avatarNotFound);
    }

    private User requireCurrentUser() {
        Long userId = currentUser.requireId();
        return users.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHENTICATED, "Authentication required"));
    }

    private static BusinessException avatarNotFound() {
        return new BusinessException(ErrorCode.NOT_FOUND, "Avatar not found");
    }
}
