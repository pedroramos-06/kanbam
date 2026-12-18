package com.example.kanban.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.support.AuthTestSupport;
import com.example.kanban.support.AuthTestSupport.AuthSession;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "kanban.avatars.dir=target/test-avatars")
class ProfileApiTest {

    private static final byte[] PNG = {
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0
    };

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    private AuthTestSupport auth;

    private AuthSession owner;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        auth = new AuthTestSupport(mockMvc, objectMapper);
        owner = auth.signUp("owner", "Owner Example");
    }

    @Test
    void patchMeTrimsAndUpdatesDisplayNameAndReturnsUserResponse() throws Exception {
        MvcResult result = mockMvc.perform(owner.authorizeWithCsrf(patch("/api/users/me"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"  Ada Lovelace  \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(owner.userId()))
                .andExpect(jsonPath("$.username").value("owner"))
                .andExpect(jsonPath("$.displayName").value("Ada Lovelace"))
                .andExpect(jsonPath("$.avatarUrl").value(nullValue()))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.avatarKey").doesNotExist())
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain("passwordHash", "avatarKey");
        assertThat(jdbc.queryForObject(
                "select display_name from users where id = ?", String.class, owner.userId()))
                .isEqualTo("Ada Lovelace");

        mockMvc.perform(owner.authorize(get("/api/auth/me")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Ada Lovelace"));
    }

    @ParameterizedTest
    @ValueSource(strings = { "", "   ", "0123456789012345678901234567890123456789012345678901234567890" })
    void patchMeRejectsAnInvalidDisplayName(String displayName) throws Exception {
        mockMvc.perform(owner.authorizeWithCsrf(patch("/api/users/me"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"" + displayName + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").isString());

        assertThat(jdbc.queryForObject(
                "select display_name from users where id = ?", String.class, owner.userId()))
                .isEqualTo("Owner Example");
    }

    @Test
    void patchMeAcceptsBoundaryDisplayNameLengths() throws Exception {
        mockMvc.perform(owner.authorizeWithCsrf(patch("/api/users/me"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"A\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("A"));

        mockMvc.perform(owner.authorizeWithCsrf(patch("/api/users/me"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"" + "d".repeat(60) + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("d".repeat(60)));
    }

    @Test
    void patchMeRejectsAMissingDisplayName() throws Exception {
        mockMvc.perform(owner.authorizeWithCsrf(patch("/api/users/me"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void patchMeWithoutASessionReturns401Unauthenticated() throws Exception {
        MvcResult result = mockMvc.perform(auth.withCsrf(patch("/api/users/me"), owner.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"Nope\"}"))
                .andReturn();

        auth.assertUnauthenticated(result);
    }

    @Test
    void patchMeWithoutCsrfReturns403ForbiddenAndChangesNothing() throws Exception {
        MvcResult result = mockMvc.perform(patch("/api/users/me")
                        .session(owner.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"Nope\"}"))
                .andReturn();

        auth.assertForbidden(result);
        assertThat(jdbc.queryForObject(
                "select display_name from users where id = ?", String.class, owner.userId()))
                .isEqualTo("Owner Example");
    }

    @Test
    void listUsersReturnsAllUsersOrderedByDisplayNameThenIdWithOnlyPublicFields() throws Exception {
        AuthSession alice = auth.signUp("alice", "Alice");
        AuthSession bob = auth.signUp("bob", "Alice");
        auth.signUp("mike", "Mike");
        auth.signUp("zoe", "Zoe");
        mockMvc.perform(bob.authorizeWithCsrf(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                        .file(new MockMultipartFile("file", "avatar.png", "image/png", PNG))))
                .andExpect(status().isOk());

        MvcResult result = mockMvc.perform(owner.authorize(get("/api/users")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(5))
                .andExpect(jsonPath("$[0].id").value(alice.userId()))
                .andExpect(jsonPath("$[0].username").value("alice"))
                .andExpect(jsonPath("$[0].displayName").value("Alice"))
                .andExpect(jsonPath("$[0].avatarUrl").value(nullValue()))
                .andExpect(jsonPath("$[1].id").value(bob.userId()))
                .andExpect(jsonPath("$[1].username").value("bob"))
                .andExpect(jsonPath("$[1].displayName").value("Alice"))
                .andExpect(jsonPath("$[1].avatarUrl").value("/api/users/" + bob.userId() + "/avatar"))
                .andExpect(jsonPath("$[2].displayName").value("Mike"))
                .andExpect(jsonPath("$[3].displayName").value("Owner Example"))
                .andExpect(jsonPath("$[4].displayName").value("Zoe"))
                .andReturn();

        String body = result.getResponse().getContentAsString();
        assertThat(body).doesNotContain("passwordHash", "avatarKey", "password");

        JsonNode users = objectMapper.readTree(body);
        for (JsonNode user : users) {
            assertThat(user.propertyNames())
                    .containsExactlyInAnyOrder("id", "username", "displayName", "avatarUrl");
        }
    }

    @Test
    void listUsersWithoutASessionReturns401Unauthenticated() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/users")).andReturn();

        auth.assertUnauthenticated(result);
    }
}
