package com.example.kanban.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Import(SessionCookieConfigTest.SessionProbeController.class)
class SessionCookieConfigTest {

    @LocalServerPort
    private int port;

    @Autowired
    private SessionProbeController probeController;

    @Test
    void sessionCookieIsJsessionidHttpOnlyAndSameSiteLax() throws Exception {
        HttpResponse<String> response = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/auth/session-probe"))
                        .GET()
                        .build(),
                HttpResponse.BodyHandlers.ofString());

        assertThat(response.statusCode()).isEqualTo(204);
        assertThat(probeController.sessionCreated).isTrue();
        List<String> setCookies = response.headers().allValues("Set-Cookie");
        assertThat(setCookies)
                .anySatisfy(cookie -> {
                    assertThat(cookie).startsWith("JSESSIONID=");
                    assertThat(cookie).contains("HttpOnly");
                    assertThat(cookie).contains("SameSite=Lax");
                });
    }

    @RestController
    static class SessionProbeController {

        private boolean sessionCreated;

        @GetMapping("/api/auth/session-probe")
        void createSession(
                jakarta.servlet.http.HttpServletRequest request,
                jakarta.servlet.http.HttpServletResponse response) {
            request.getSession(true);
            this.sessionCreated = true;
            response.setStatus(204);
        }
    }
}
