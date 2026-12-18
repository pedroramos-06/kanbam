package com.example.kanban.user;

import java.util.Arrays;
import java.util.Optional;
import org.springframework.http.MediaType;

/**
 * The image formats accepted for uploaded avatars, detected from file content
 * and matched against the generated file extension used to serve them back.
 */
enum AvatarImageType {

    PNG("png", MediaType.IMAGE_PNG),
    JPEG("jpg", MediaType.IMAGE_JPEG),
    WEBP("webp", MediaType.parseMediaType("image/webp"));

    private final String extension;

    private final MediaType mediaType;

    AvatarImageType(String extension, MediaType mediaType) {
        this.extension = extension;
        this.mediaType = mediaType;
    }

    String extension() {
        return extension;
    }

    MediaType mediaType() {
        return mediaType;
    }

    static Optional<AvatarImageType> detect(byte[] content) {
        if (isPng(content)) {
            return Optional.of(PNG);
        }
        if (isJpeg(content)) {
            return Optional.of(JPEG);
        }
        if (isWebp(content)) {
            return Optional.of(WEBP);
        }
        return Optional.empty();
    }

    static Optional<AvatarImageType> fromFileName(String fileName) {
        int dot = fileName.lastIndexOf('.');
        if (dot < 0) {
            return Optional.empty();
        }
        String extension = fileName.substring(dot + 1);
        return Arrays.stream(values())
                .filter(type -> type.extension.equals(extension))
                .findFirst();
    }

    private static boolean isPng(byte[] content) {
        return content.length >= 8
                && content[0] == (byte) 0x89
                && content[1] == 0x50
                && content[2] == 0x4E
                && content[3] == 0x47
                && content[4] == 0x0D
                && content[5] == 0x0A
                && content[6] == 0x1A
                && content[7] == 0x0A;
    }

    private static boolean isJpeg(byte[] content) {
        return content.length >= 3
                && content[0] == (byte) 0xFF
                && content[1] == (byte) 0xD8
                && content[2] == (byte) 0xFF;
    }

    private static boolean isWebp(byte[] content) {
        return content.length >= 12
                && content[0] == 'R'
                && content[1] == 'I'
                && content[2] == 'F'
                && content[3] == 'F'
                && content[8] == 'W'
                && content[9] == 'E'
                && content[10] == 'B'
                && content[11] == 'P';
    }
}
