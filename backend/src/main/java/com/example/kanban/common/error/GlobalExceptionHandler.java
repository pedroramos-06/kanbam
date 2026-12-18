package com.example.kanban.common.error;

import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Maps business-rule violations, invalid request bodies and arguments, and
 * requests that match no handler to the single API error shape.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

	@ExceptionHandler(BusinessException.class)
	public ResponseEntity<ErrorResponse> handleBusinessException(BusinessException exception) {
		ErrorCode code = exception.code();
		return ResponseEntity.status(code.status())
				.body(new ErrorResponse(code.status().value(), code.name(), exception.getMessage(),
						exception.columnId(), exception.limit(), exception.count()));
	}

	@ExceptionHandler(MethodArgumentNotValidException.class)
	public ResponseEntity<ErrorResponse> handleMethodArgumentNotValid(MethodArgumentNotValidException exception) {
		String message = exception.getBindingResult().getFieldErrors().stream()
				.findFirst()
				.map(error -> error.getField() + " " + error.getDefaultMessage())
				.orElse("Request validation failed");
		return validationFailed(message);
	}

	@ExceptionHandler({ HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class })
	public ResponseEntity<ErrorResponse> handleUnreadableRequest() {
		return validationFailed("Malformed or invalid request value");
	}

	@ExceptionHandler(MissingServletRequestPartException.class)
	public ResponseEntity<ErrorResponse> handleMissingPart(MissingServletRequestPartException exception) {
		return validationFailed(exception.getRequestPartName() + " is required");
	}

	@ExceptionHandler(MaxUploadSizeExceededException.class)
	public ResponseEntity<ErrorResponse> handleUploadTooLarge() {
		return validationFailed("Uploaded file must be at most 2 MB");
	}

	@ExceptionHandler({ MultipartException.class, HttpMediaTypeNotSupportedException.class })
	public ResponseEntity<ErrorResponse> handleInvalidMultipart() {
		return validationFailed("Malformed multipart request");
	}

	@ExceptionHandler(NoResourceFoundException.class)
	public ResponseEntity<ErrorResponse> handleNoResourceFound() {
		ErrorCode code = ErrorCode.NOT_FOUND;
		return ResponseEntity.status(code.status())
				.body(new ErrorResponse(code.status().value(), code.name(), "Resource not found", null, null, null));
	}

	private ResponseEntity<ErrorResponse> validationFailed(String message) {
		ErrorCode code = ErrorCode.VALIDATION_FAILED;
		return ResponseEntity.status(code.status())
				.body(new ErrorResponse(code.status().value(), code.name(), message, null, null, null));
	}
}
