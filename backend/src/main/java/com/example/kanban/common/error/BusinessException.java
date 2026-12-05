package com.example.kanban.common.error;

import java.util.Objects;

/**
 * A business-rule violation carrying its typed error code. Mapped to an
 * {@link ErrorResponse} by the global handler.
 */
public class BusinessException extends RuntimeException {

	private final ErrorCode code;

	private final Long columnId;

	private final Integer limit;

	private final Integer count;

	public BusinessException(ErrorCode code, String message) {
		this(code, message, null, null, null);
	}

	public BusinessException(ErrorCode code, String message, Long columnId, Integer limit, Integer count) {
		super(message);
		this.code = Objects.requireNonNull(code, "code");
		this.columnId = columnId;
		this.limit = limit;
		this.count = count;
	}

	public ErrorCode code() {
		return this.code;
	}

	public Long columnId() {
		return this.columnId;
	}

	public Integer limit() {
		return this.limit;
	}

	public Integer count() {
		return this.count;
	}
}
