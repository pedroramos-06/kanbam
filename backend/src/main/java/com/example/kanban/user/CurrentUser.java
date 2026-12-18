package com.example.kanban.user;

import com.example.kanban.common.error.BusinessException;
import com.example.kanban.common.error.ErrorCode;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * Reads the authenticated user id from the security context. Authentication is
 * established by the security filter chain; this component is the service-layer
 * entry point for "who is making this request".
 */
@Component
public class CurrentUser {

    public Long requireId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken
                || !(authentication.getPrincipal() instanceof Long userId)) {
            throw new BusinessException(ErrorCode.UNAUTHENTICATED, "Authentication required");
        }
        return userId;
    }
}
