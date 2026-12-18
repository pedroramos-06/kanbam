package com.example.kanban.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import com.example.kanban.KanbanApplication;
import com.example.kanban.user.AvatarStorage.StoredAvatar;
import com.example.kanban.user.UserDtos.UpdateProfileRequest;
import com.example.kanban.user.UserDtos.UserResponse;
import com.example.kanban.user.UserDtos.UserSummary;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * ID-12: users, profile fields and uploaded avatars survive a back-end restart.
 * Two contexts run against the same temporary file-mode H2 database and avatar
 * directory; the second reads the data back through the service layer.
 */
class ProfilePersistenceTest {

    private static final byte[] PNG = {
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0
    };

    @TempDir
    Path tempDir;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void profileAndUploadedAvatarSurviveRestartingTheApplicationOnTheSameFileDatabase() {
        String databaseUrl = "jdbc:h2:file:" + tempDir.resolve("kanban") + ";LOCK_TIMEOUT=10000";
        Path avatarsDir = tempDir.resolve("avatars");

        long userId;
        String avatarKey;
        try (ConfigurableApplicationContext first = start(databaseUrl, avatarsDir)) {
            UserRepository users = first.getBean(UserRepository.class);
            User user = users.saveAndFlush(new User("ada", "Ada", "$2a$10$hash"));
            userId = user.getId();
            authenticate(userId);

            UserService service = first.getBean(UserService.class);
            UserResponse updated = service.updateProfile(new UpdateProfileRequest("  Ada Lovelace  "));
            assertThat(updated.displayName()).isEqualTo("Ada Lovelace");

            UserResponse uploaded = service.uploadAvatar(
                    new MockMultipartFile("file", "avatar.png", "image/png", PNG));
            assertThat(uploaded.avatarUrl()).isEqualTo("/api/users/" + userId + "/avatar");

            avatarKey = users.findById(userId).orElseThrow().getAvatarKey();
            assertThat(avatarKey).isNotNull();
            assertThat(avatarsDir.resolve(avatarKey)).isRegularFile();
        }

        try (ConfigurableApplicationContext second = start(databaseUrl, avatarsDir)) {
            UserRepository users = second.getBean(UserRepository.class);
            User user = users.findByUsername("ada").orElseThrow();
            assertThat(user.getDisplayName()).isEqualTo("Ada Lovelace");
            assertThat(user.getAvatarKey()).isEqualTo(avatarKey);
            assertThat(avatarsDir.resolve(avatarKey)).isRegularFile();

            authenticate(user.getId());
            UserService service = second.getBean(UserService.class);

            UserResponse me = second.getBean(AuthService.class).me();
            assertThat(me.displayName()).isEqualTo("Ada Lovelace");
            assertThat(me.avatarUrl()).isEqualTo("/api/users/" + userId + "/avatar");

            StoredAvatar avatar = service.avatar(userId);
            assertThat(avatar.content()).isEqualTo(PNG);
            assertThat(avatar.mediaType()).isEqualTo(MediaType.IMAGE_PNG);

            assertThat(service.listUsers())
                    .extracting(UserSummary::username, UserSummary::displayName, UserSummary::avatarUrl)
                    .containsExactly(tuple("ada", "Ada Lovelace", "/api/users/" + userId + "/avatar"));

            service.removeAvatar();
            assertThat(users.findById(userId).orElseThrow().getAvatarKey()).isNull();
            assertThat(avatarsDir.resolve(avatarKey)).doesNotExist();
        }
    }

    private static void authenticate(long userId) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(userId, null, List.of()));
    }

    private static ConfigurableApplicationContext start(String databaseUrl, Path avatarsDir) {
        return new SpringApplicationBuilder(KanbanApplication.class)
                .web(WebApplicationType.NONE)
                .run("--spring.datasource.url=" + databaseUrl,
                        "--kanban.avatars.dir=" + avatarsDir);
    }
}
