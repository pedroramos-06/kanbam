package com.example.kanban.common.error;

import org.springframework.http.HttpStatus;

/**
 * Stable machine-readable error codes from the API contract in {@code SPEC.md}.
 */
public enum ErrorCode {

	WIP_LIMIT_EXCEEDED(HttpStatus.CONFLICT),
	LIMIT_BELOW_CARD_COUNT(HttpStatus.CONFLICT),
	REORDER_NOT_ALLOWED_WHILE_SORTED(HttpStatus.CONFLICT),
	VALIDATION_FAILED(HttpStatus.BAD_REQUEST),
	NOT_FOUND(HttpStatus.NOT_FOUND);

	private final HttpStatus status;

	ErrorCode(HttpStatus status) {
		this.status = status;
	}

	public HttpStatus status() {
		return status;
	}
}
