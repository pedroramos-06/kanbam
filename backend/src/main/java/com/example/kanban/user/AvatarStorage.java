package com.example.kanban.user;

import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Stores uploaded avatar images under the configured directory using generated
 * file names, and serves them back with the content type implied by the
 * extension. Nothing outside the directory can be read or deleted through a
 * stored key.
 */
@Component
public class AvatarStorage {

    public static final int MAX_BYTES = 2 * 1024 * 1024;

    private final Path root;

    public AvatarStorage(@Value("${kanban.avatars.dir:./data/avatars}") String directory) {
        this.root = Paths.get(directory).toAbsolutePath().normalize();
    }

    /** Validates the upload by declared type, content and size, then stores it. */
    public String store(MultipartFile file) {
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException exception) {
            throw validationFailed("Avatar file could not be read");
        }
        if (file.isEmpty() || content.length == 0) {
            throw validationFailed("Avatar file is required");
        }
        if (content.length > MAX_BYTES) {
            throw validationFailed("Avatar file must be at most 2 MB");
        }
        AvatarImageType type = AvatarImageType.detect(content)
                .orElseThrow(() -> validationFailed("Avatar file must be a PNG, JPEG or WebP image"));
        if (!type.mediaType().toString().equals(normalizeContentType(file.getContentType()))) {
            throw validationFailed("Avatar file type must be PNG, JPEG or WebP and match its content");
        }

        String key = UUID.randomUUID() + "." + type.extension();
        io("Failed to store avatar", () -> {
            Files.createDirectories(root);
            Files.write(root.resolve(key), content, StandardOpenOption.CREATE_NEW);
            return null;
        });
        return key;
    }

    public Optional<StoredAvatar> load(String key) {
        return resolveKey(key).flatMap(path -> {
            Optional<AvatarImageType> type = AvatarImageType.fromFileName(path.getFileName().toString());
            if (type.isEmpty() || !Files.isRegularFile(path)) {
                return Optional.empty();
            }
            byte[] content = io("Failed to read avatar", () -> Files.readAllBytes(path));
            return Optional.of(new StoredAvatar(content, type.get().mediaType()));
        });
    }

    public void delete(String key) {
        resolveKey(key).ifPresent(path ->
                io("Failed to delete avatar", () -> Files.deleteIfExists(path)));
    }

    private Optional<Path> resolveKey(String key) {
        if (key == null || key.isBlank()) {
            return Optional.empty();
        }
        Path fileName;
        try {
            fileName = Paths.get(key).getFileName();
        } catch (InvalidPathException exception) {
            return Optional.empty();
        }
        if (fileName == null || !fileName.toString().equals(key)) {
            return Optional.empty();
        }
        Path resolved = root.resolve(fileName).normalize();
        if (!resolved.startsWith(root) || !resolved.getParent().equals(root)) {
            return Optional.empty();
        }
        return Optional.of(resolved);
    }

    private static String normalizeContentType(String contentType) {
        if (contentType == null) {
            return "";
        }
        try {
            MediaType parsed = MediaType.parseMediaType(contentType);
            return (parsed.getType() + "/" + parsed.getSubtype()).toLowerCase(Locale.ROOT);
        } catch (InvalidMediaTypeException exception) {
            return "";
        }
    }

    private static BusinessException validationFailed(String message) {
        return new BusinessException(ErrorCode.VALIDATION_FAILED, message);
    }

    private static <T> T io(String message, IoAction<T> action) {
        try {
            return action.run();
        } catch (IOException exception) {
            throw new UncheckedIOException(message, exception);
        }
    }

    @FunctionalInterface
    private interface IoAction<T> {
        T run() throws IOException;
    }

    public record StoredAvatar(byte[] content, MediaType mediaType) {
    }
}
