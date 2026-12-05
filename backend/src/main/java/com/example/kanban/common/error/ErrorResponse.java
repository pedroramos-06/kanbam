package com.example.kanban.common.error;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * The single JSON error shape returned by every endpoint. The WIP detail fields
 * are omitted when they do not apply.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ErrorResponse(
		int status,
		String code,
		String message,
		Long columnId,
		Integer limit,
		Integer count) {
}
