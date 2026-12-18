package com.example.kanban.user;

import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import com.example.kanban.user.UserDtos.LoginRequest;
import com.example.kanban.user.UserDtos.SignupRequest;
import com.example.kanban.user.UserDtos.UserResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Account creation, login, logout and current-user lookup. Sessions carry the
 * authenticated user id as the security principal, which is what
 * {@link CurrentUser} reads.
 */
@Service
public class AuthService {

    private static final String INVALID_CREDENTIALS_MESSAGE = "Invalid username or password";

    private static final String USERNAME_TAKEN_MESSAGE = "Username is already taken";

    private static final String PASSWORD_TOO_LONG_MESSAGE = "password must be at most 72 bytes";

    /** BCrypt hashes at most 72 bytes; exceeding that throws instead of hashing. */
    private static final int MAX_PASSWORD_BYTES = 72;

    private final UserRepository users;

    private final PasswordEncoder passwordEncoder;

    private final CurrentUser currentUser;

    private final SecurityContextRepository securityContextRepository;

    private final String sessionCookieName;

    /** A valid BCrypt hash matched against when the username is unknown, so timing stays uniform. */
    private final String dummyPasswordHash;

    public AuthService(
            UserRepository users,
            PasswordEncoder passwordEncoder,
            CurrentUser currentUser,
            SecurityContextRepository securityContextRepository,
            @Value("${server.servlet.session.cookie.name:JSESSIONID}") String sessionCookieName) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.currentUser = currentUser;
        this.securityContextRepository = securityContextRepository;
        this.sessionCookieName = sessionCookieName;
        this.dummyPasswordHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    @Transactional
    public UserResponse signup(
            SignupRequest request, HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        if (request.password().getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, PASSWORD_TOO_LONG_MESSAGE);
        }
        if (users.existsByUsername(request.username())) {
            throw new BusinessException(ErrorCode.USERNAME_TAKEN, USERNAME_TAKEN_MESSAGE);
        }
        User user = new User(
                request.username(),
                request.displayName(),
                passwordEncoder.encode(request.password()));
        try {
            user = users.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            throw new BusinessException(ErrorCode.USERNAME_TAKEN, USERNAME_TAKEN_MESSAGE);
        }
        startSession(user, httpRequest, httpResponse);
        return UserDtos.toResponse(user);
    }

    @Transactional(readOnly = true)
    public UserResponse login(
            LoginRequest request, HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        User user = users.findByUsername(request.username()).orElse(null);
        String passwordHash = user == null ? dummyPasswordHash : user.getPasswordHash();
        boolean passwordMatches = passwordEncoder.matches(request.password(), passwordHash);
        if (user == null || !passwordMatches) {
            throw invalidCredentials();
        }
        startSession(user, httpRequest, httpResponse);
        return UserDtos.toResponse(user);
    }

    public void logout(HttpServletRequest request, HttpServletResponse response) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        String path = request.getContextPath().isEmpty() ? "/" : request.getContextPath();
        ResponseCookie cleared = ResponseCookie.from(sessionCookieName, "")
                .path(path)
                .maxAge(0)
                .httpOnly(true)
                .sameSite("Lax")
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cleared.toString());
    }

    @Transactional(readOnly = true)
    public UserResponse me() {
        Long userId = currentUser.requireId();
        User user = users.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHENTICATED, "Authentication required"));
        return UserDtos.toResponse(user);
    }

    private void startSession(User user, HttpServletRequest request, HttpServletResponse response) {
        if (request.getSession(false) != null) {
            request.changeSessionId();
        }
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(new UsernamePasswordAuthenticationToken(user.getId(), null, List.of()));
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, request, response);
    }

    private static BusinessException invalidCredentials() {
        return new BusinessException(ErrorCode.INVALID_CREDENTIALS, INVALID_CREDENTIALS_MESSAGE);
    }
}
