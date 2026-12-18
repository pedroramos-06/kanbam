package com.example.kanban.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

class AvatarStorageTest {

    private static final byte[] PNG = {
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0
    };

    @TempDir
    Path tempDir;

    @Test
    void storesTheFileUnderTheConfiguredDirectoryAndLoadsItBack() {
        AvatarStorage storage = new AvatarStorage(tempDir.resolve("avatars").toString());

        String key = storage.store(new MockMultipartFile("file", "photo.png", "image/png", PNG));

        assertThat(key).endsWith(".png");
        Path stored = tempDir.resolve("avatars").resolve(key);
        assertThat(stored).isRegularFile();
        assertThat(storage.load(key))
                .get()
                .satisfies(avatar -> {
                    assertThat(avatar.content()).isEqualTo(PNG);
                    assertThat(avatar.mediaType()).isEqualTo(MediaType.IMAGE_PNG);
                });
    }

    @Test
    void rejectsAFileWithNoOrMalformedDeclaredContentType() {
        AvatarStorage storage = new AvatarStorage(tempDir.toString());

        assertThatThrownBy(() -> storage.store(new MockMultipartFile("file", "photo.png", null, PNG)))
                .isInstanceOf(BusinessException.class)
                .extracting(exception -> ((BusinessException) exception).code())
                .isEqualTo(ErrorCode.VALIDATION_FAILED);
        assertThatThrownBy(() -> storage.store(
                        new MockMultipartFile("file", "photo.png", "not-a-media-type", PNG)))
                .isInstanceOf(BusinessException.class)
                .extracting(exception -> ((BusinessException) exception).code())
                .isEqualTo(ErrorCode.VALIDATION_FAILED);
    }

    @Test
    void rejectsAnUnreadableUploadAsValidationFailed() {
        AvatarStorage storage = new AvatarStorage(tempDir.toString());
        MultipartFile unreadable = new MockMultipartFile("file", "photo.png", "image/png", PNG) {
            @Override
            public byte[] getBytes() throws IOException {
                throw new IOException("read failure");
            }
        };

        assertThatThrownBy(() -> storage.store(unreadable))
                .isInstanceOf(BusinessException.class)
                .extracting(exception -> ((BusinessException) exception).code())
                .isEqualTo(ErrorCode.VALIDATION_FAILED);
    }

    @Test
    void wrapsAStorageFailureAsAnUncheckedIoException() throws Exception {
        Path notADirectory = tempDir.resolve("not-a-directory");
        Files.write(notADirectory, PNG);
        AvatarStorage storage = new AvatarStorage(notADirectory.toString());

        assertThatThrownBy(() -> storage.store(
                        new MockMultipartFile("file", "photo.png", "image/png", PNG)))
                .isInstanceOf(UncheckedIOException.class);
    }

    @Test
    void loadReturnsEmptyForMissingOrUnsafeKeys() throws Exception {
        AvatarStorage storage = new AvatarStorage(tempDir.resolve("avatars").toString());
        Path outside = tempDir.resolve("outside.png");
        Files.write(outside, PNG);

        assertThat(storage.load(null)).isEmpty();
        assertThat(storage.load("  ")).isEmpty();
        assertThat(storage.load("missing.png")).isEmpty();
        assertThat(storage.load("../outside.png")).isEmpty();
        assertThat(storage.load("nested/photo.png")).isEmpty();
        assertThat(storage.load("file-without-extension")).isEmpty();
        assertThat(storage.load("..")).isEmpty();
        assertThat(storage.load("bad\0key")).isEmpty();
    }

    @Test
    void deleteRemovesTheFileAndIgnoresMissingOrUnsafeKeys() throws Exception {
        AvatarStorage storage = new AvatarStorage(tempDir.resolve("avatars").toString());
        Path outside = tempDir.resolve("outside.png");
        Files.write(outside, PNG);
        String key = storage.store(new MockMultipartFile("file", "photo.png", "image/png", PNG));

        storage.delete(key);
        assertThat(tempDir.resolve("avatars").resolve(key)).doesNotExist();
        assertThat(storage.load(key)).isEmpty();

        storage.delete(key);
        storage.delete(null);
        storage.delete("../outside.png");
        storage.delete("nested/photo.png");
        assertThat(outside).isRegularFile();
    }
}
