package com.example.kanban.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Locale;

/**
 * Request and response records for the auth and profile API. Kept together
 * because they change as one contract.
 */
public final class UserDtos {

    private UserDtos() {
    }

    public record SignupRequest(
            @NotBlank
            @Pattern(
                    regexp = "[a-z0-9_]{3,30}",
                    message = "must be 3 to 30 lowercase letters, digits or underscores")
            String username,
            @NotBlank @Size(max = 60, message = "must be between 1 and 60 characters") String displayName,
            @NotNull @Size(min = 8, max = 72, message = "must be between 8 and 72 characters") String password) {

        public SignupRequest {
            username = username == null ? null : username.trim().toLowerCase(Locale.ROOT);
            displayName = displayName == null ? null : displayName.trim();
        }
    }

    public record LoginRequest(@NotBlank String username, @NotNull String password) {

        public LoginRequest {
            username = username == null ? null : username.trim().toLowerCase(Locale.ROOT);
        }
    }

    public record UpdateProfileRequest(
            @NotBlank @Size(max = 60, message = "must be between 1 and 60 characters") String displayName) {

        public UpdateProfileRequest {
            displayName = displayName == null ? null : displayName.trim();
        }
    }

    public record UserResponse(Long id, String username, String displayName, String avatarUrl) {
    }

    public record UserSummary(Long id, String username, String displayName, String avatarUrl) {
    }

    static UserResponse toResponse(User user) {
        return new UserResponse(user.getId(), user.getUsername(), user.getDisplayName(), avatarUrl(user));
    }

    public static UserSummary toSummary(User user) {
        return new UserSummary(user.getId(), user.getUsername(), user.getDisplayName(), avatarUrl(user));
    }

    private static String avatarUrl(User user) {
        return user.getAvatarKey() == null ? null : "/api/users/" + user.getId() + "/avatar";
    }
}
