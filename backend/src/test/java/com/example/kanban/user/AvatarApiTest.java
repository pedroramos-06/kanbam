package com.example.kanban.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.support.AuthTestSupport;
import com.example.kanban.support.AuthTestSupport.AuthSession;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "kanban.avatars.dir=target/test-avatars")
class AvatarApiTest {

    private static final Path AVATAR_DIR = Paths.get("target/test-avatars").toAbsolutePath();

    private static final byte[] PNG = {
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0
    };

    private static final byte[] JPEG = {
            (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10, 'J', 'F', 'I', 'F', 0
    };

    private static final byte[] WEBP = {
            'R', 'I', 'F', 'F', 0x1A, 0, 0, 0, 'W', 'E', 'B', 'P', 'V', 'P', '8', ' ', 0
    };

    private static final int TWO_MEGABYTES = 2 * 1024 * 1024;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    private AuthTestSupport auth;

    private AuthSession owner;

    @BeforeEach
    void setUp() throws Exception {
        deleteRecursively(AVATAR_DIR);
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        auth = new AuthTestSupport(mockMvc, objectMapper);
        owner = auth.signUp("owner", "Owner Example");
    }

    @Test
    void uploadPngStoresAFileAndReturnsAvatarUrlWithoutPrivateFields() throws Exception {
        MvcResult result = mockMvc.perform(owner.authorizeWithCsrf(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                        .file(new MockMultipartFile("file", "my photo.png", "image/png", PNG))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(owner.userId()))
                .andExpect(jsonPath("$.username").value("owner"))
                .andExpect(jsonPath("$.displayName").value("Owner Example"))
                .andExpect(jsonPath("$.avatarUrl").value("/api/users/" + owner.userId() + "/avatar"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.avatarKey").doesNotExist())
                .andReturn();

        assertThat(result.getResponse().getContentAsString())
                .doesNotContain("passwordHash", "avatarKey", "my photo.png");

        String key = avatarKeyOf(owner.userId());
        assertThat(key).isNotNull().endsWith(".png").doesNotContain("my photo");
        assertThat(AVATAR_DIR.resolve(key)).isRegularFile();
        assertThat(Files.readAllBytes(AVATAR_DIR.resolve(key))).isEqualTo(PNG);
        assertThat(avatarFiles()).hasSize(1);

        mockMvc.perform(owner.authorize(get("/api/users/{id}/avatar", owner.userId())))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andExpect(content().bytes(PNG));
    }

    static Stream<Arguments> acceptedFormats() {
        return Stream.of(
                Arguments.of("image/jpeg", "photo.jpg", JPEG, MediaType.IMAGE_JPEG, ".jpg"),
                Arguments.of("image/webp", "photo.webp", WEBP, MediaType.parseMediaType("image/webp"), ".webp"));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("acceptedFormats")
    void uploadAcceptsJpegAndWebpAndServesTheStoredContentType(
            String contentType, String filename, byte[] bytes, MediaType servedType, String extension)
            throws Exception {
        mockMvc.perform(owner.authorizeWithCsrf(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                        .file(new MockMultipartFile("file", filename, contentType, bytes))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value("/api/users/" + owner.userId() + "/avatar"));

        String key = avatarKeyOf(owner.userId());
        assertThat(key).endsWith(extension);

        mockMvc.perform(owner.authorize(get("/api/users/{id}/avatar", owner.userId())))
                .andExpect(status().isOk())
                .andExpect(content().contentType(servedType))
                .andExpect(content().bytes(bytes));
    }

    @Test
    void replacingAnAvatarDeletesTheOldFileAndServesTheNewOne() throws Exception {
        String oldKey = uploadAvatar(owner, "first.png", "image/png", PNG);
        Path oldFile = AVATAR_DIR.resolve(oldKey);
        assertThat(oldFile).isRegularFile();

        mockMvc.perform(owner.authorizeWithCsrf(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                        .file(new MockMultipartFile("file", "second.jpg", "image/jpeg", JPEG))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value("/api/users/" + owner.userId() + "/avatar"));

        String newKey = avatarKeyOf(owner.userId());
        assertThat(newKey).isNotEqualTo(oldKey).endsWith(".jpg");
        assertThat(oldFile).doesNotExist();
        assertThat(avatarFiles()).containsExactly(AVATAR_DIR.resolve(newKey));

        mockMvc.perform(owner.authorize(get("/api/users/{id}/avatar", owner.userId())))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(content().bytes(JPEG));
    }

    record InvalidUpload(String name, String filename, String contentType, byte[] content) {
        @Override
        public String toString() {
            return name;
        }
    }

    static Stream<InvalidUpload> invalidUploads() {
        byte[] oversized = new byte[TWO_MEGABYTES + 1];
        System.arraycopy(PNG, 0, oversized, 0, PNG.length);
        return Stream.of(
                new InvalidUpload("empty file", "empty.png", "image/png", new byte[0]),
                new InvalidUpload("declared type is not an image", "image.png", "text/plain", PNG),
                new InvalidUpload("content is not an image", "fake.png", "image/png", "not an image".getBytes()),
                new InvalidUpload("declared type does not match content", "mismatch.png", "image/png", JPEG),
                new InvalidUpload("unsupported image format", "image.gif", "image/gif", "GIF89a".getBytes()),
                new InvalidUpload("file is larger than 2 MB", "huge.png", "image/png", oversized));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("invalidUploads")
    void invalidUploadReturns400ValidationFailedAndLeavesTheExistingAvatarUntouched(InvalidUpload upload)
            throws Exception {
        String oldKey = uploadAvatar(owner, "current.png", "image/png", PNG);
        Path oldFile = AVATAR_DIR.resolve(oldKey);

        mockMvc.perform(owner.authorizeWithCsrf(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                        .file(new MockMultipartFile("file", upload.filename(), upload.contentType(), upload.content()))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").isString());

        assertThat(avatarKeyOf(owner.userId())).isEqualTo(oldKey);
        assertThat(oldFile).isRegularFile();
        assertThat(Files.readAllBytes(oldFile)).isEqualTo(PNG);
        assertThat(avatarFiles()).containsExactly(oldFile);
    }

    @Test
    void uploadAcceptsAFileOfExactlyTwoMegabytes() throws Exception {
        byte[] exact = new byte[TWO_MEGABYTES];
        System.arraycopy(PNG, 0, exact, 0, PNG.length);

        mockMvc.perform(owner.authorizeWithCsrf(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                        .file(new MockMultipartFile("file", "exact.png", "image/png", exact))))
                .andExpect(status().isOk());

        String key = avatarKeyOf(owner.userId());
        assertThat(AVATAR_DIR.resolve(key)).isRegularFile();
        assertThat(Files.size(AVATAR_DIR.resolve(key))).isEqualTo(TWO_MEGABYTES);
    }

    @Test
    void uploadWithoutAFilePartReturns400ValidationFailed() throws Exception {
        mockMvc.perform(owner.authorizeWithCsrf(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                        .file(new MockMultipartFile("other", "avatar.png", "image/png", PNG))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").isString());

        assertThat(avatarKeyOf(owner.userId())).isNull();
        assertThat(avatarFiles()).isEmpty();
    }

    @Test
    void uploadWithoutMultipartContentReturns400ValidationFailed() throws Exception {
        mockMvc.perform(owner.authorizeWithCsrf(put("/api/users/me/avatar"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").isString());
    }

    @Test
    void uploadWithoutCsrfReturns403ForbiddenAndStoresNothing() throws Exception {
        MvcResult result = mockMvc.perform(owner.authorize(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                        .file(new MockMultipartFile("file", "avatar.png", "image/png", PNG))))
                .andReturn();

        auth.assertForbidden(result);
        assertThat(avatarKeyOf(owner.userId())).isNull();
        assertThat(avatarFiles()).isEmpty();
    }

    @Test
    void removeAvatarClearsTheKeyDeletesTheFileAndReturnsNullAvatarUrl() throws Exception {
        String key = uploadAvatar(owner, "avatar.png", "image/png", PNG);
        Path file = AVATAR_DIR.resolve(key);

        mockMvc.perform(owner.authorizeWithCsrf(delete("/api/users/me/avatar")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(owner.userId()))
                .andExpect(jsonPath("$.displayName").value("Owner Example"))
                .andExpect(jsonPath("$.avatarUrl").value(nullValue()))
                .andExpect(jsonPath("$.avatarKey").doesNotExist());

        assertThat(avatarKeyOf(owner.userId())).isNull();
        assertThat(file).doesNotExist();
        assertThat(avatarFiles()).isEmpty();

        mockMvc.perform(owner.authorize(get("/api/users/{id}/avatar", owner.userId())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                .andExpect(jsonPath("$.message").isString());
    }

    @Test
    void removeAvatarWhenNoAvatarIsSetReturnsNullAvatarUrl() throws Exception {
        mockMvc.perform(owner.authorizeWithCsrf(delete("/api/users/me/avatar")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value(nullValue()));
    }

    @Test
    void getAvatarReturns404ForAnUnknownUserOrAUserWithoutAnAvatar() throws Exception {
        mockMvc.perform(owner.authorize(get("/api/users/{id}/avatar", 9999)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                .andExpect(jsonPath("$.message").isString());

        mockMvc.perform(owner.authorize(get("/api/users/{id}/avatar", owner.userId())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void getAvatarReturns404WhenTheStoredFileIsMissing() throws Exception {
        String key = uploadAvatar(owner, "avatar.png", "image/png", PNG);
        Files.delete(AVATAR_DIR.resolve(key));

        mockMvc.perform(owner.authorize(get("/api/users/{id}/avatar", owner.userId())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void avatarEndpointsRequireAuthenticationAndDeleteRequiresCsrf() throws Exception {
        MvcResult unauthenticatedGet = mockMvc.perform(get("/api/users/{id}/avatar", owner.userId()))
                .andReturn();
        auth.assertUnauthenticated(unauthenticatedGet);

        MvcResult unauthenticatedUpload = mockMvc.perform(auth.withCsrf(
                        multipart(HttpMethod.PUT, "/api/users/me/avatar")
                                .file(new MockMultipartFile("file", "avatar.png", "image/png", PNG)),
                        owner.csrf()))
                .andReturn();
        auth.assertUnauthenticated(unauthenticatedUpload);

        MvcResult unauthenticatedDelete = mockMvc.perform(auth.withCsrf(
                        delete("/api/users/me/avatar"), owner.csrf()))
                .andReturn();
        auth.assertUnauthenticated(unauthenticatedDelete);

        MvcResult deleteWithoutCsrf = mockMvc.perform(delete("/api/users/me/avatar")
                        .session(owner.session()))
                .andReturn();
        auth.assertForbidden(deleteWithoutCsrf);
    }

    private String uploadAvatar(AuthSession session, String filename, String contentType, byte[] content)
            throws Exception {
        MvcResult result = mockMvc.perform(session.authorizeWithCsrf(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                        .file(new MockMultipartFile("file", filename, contentType, content))))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(result.getResponse().getContentAsString()).contains("/api/users/" + session.userId() + "/avatar");
        return avatarKeyOf(session.userId());
    }

    private String avatarKeyOf(long userId) {
        return jdbc.queryForObject("select avatar_key from users where id = ?", String.class, userId);
    }

    private static List<Path> avatarFiles() throws IOException {
        if (!Files.exists(AVATAR_DIR)) {
            return List.of();
        }
        try (Stream<Path> files = Files.list(AVATAR_DIR)) {
            return files.sorted().toList();
        }
    }

    private static void deleteRecursively(Path directory) throws IOException {
        if (!Files.exists(directory)) {
            return;
        }
        try (Stream<Path> paths = Files.walk(directory)) {
            paths.sorted(Comparator.reverseOrder()).forEach(path -> {
                try {
                    Files.delete(path);
                } catch (IOException exception) {
                    throw new UncheckedIOException(exception);
                }
            });
        }
    }
}
