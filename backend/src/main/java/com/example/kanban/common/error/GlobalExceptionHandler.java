package com.example.kanban.common.error;

import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/**
 * Maps every error that leaves the application to the single API error shape.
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
	public ResponseEntity<ErrorResponse> handleUnreadableRequest(Exception exception) {
		return validationFailed("Malformed or invalid request value");
	}

	private ResponseEntity<ErrorResponse> validationFailed(String message) {
		ErrorCode code = ErrorCode.VALIDATION_FAILED;
		return ResponseEntity.status(code.status())
				.body(new ErrorResponse(code.status().value(), code.name(), message, null, null, null));
	}
}
