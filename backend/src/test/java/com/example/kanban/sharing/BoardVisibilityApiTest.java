package com.example.kanban.sharing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.board.BoardService;
import com.example.kanban.support.AuthTestSupport;
import com.example.kanban.support.AuthTestSupport.AuthSession;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.orm.jpa.JpaSystemException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

/**
 * SHARE-1 and SHARE-2: creating a board creates the creator's owner membership
 * in the same transaction, board responses carry the current user's role and
 * the owner summary, and the board list only shows boards the user belongs to.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BoardVisibilityApiTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private BoardService boardService;

    @Autowired
    private ObjectMapper objectMapper;

    private AuthTestSupport auth;

    private AuthSession alice;

    private AuthSession bob;

    private AuthSession carol;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        auth = new AuthTestSupport(mockMvc, objectMapper);
        alice = auth.signUp("alice", "Alice Owner");
        bob = auth.signUp("bob", "Bob Member");
        carol = auth.signUp("carol", "Carol Other");
    }

    @Test
    void creatingABoardCreatesExactlyOneOwnerMembershipAndReturnsOwnerFields() throws Exception {
        MvcResult result = mockMvc.perform(alice.authorizeWithCsrf(post("/api/boards"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Sprint\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("owner"))
                .andExpect(jsonPath("$.owner.id").value(alice.userId()))
                .andExpect(jsonPath("$.owner.username").value("alice"))
                .andExpect(jsonPath("$.owner.displayName").value("Alice Owner"))
                .andExpect(jsonPath("$.owner.avatarUrl").value(nullValue()))
                .andExpect(jsonPath("$.owner.passwordHash").doesNotExist())
                .andReturn();
        long boardId = objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();

        assertThat(jdbc.queryForObject(
                        "select owner_id from boards where id = ?", Long.class, boardId))
                .isEqualTo(alice.userId());
        assertThat(membershipCount(boardId)).isEqualTo(1);
        assertThat(jdbc.queryForObject(
                        "select user_id from board_members where board_id = ?", Long.class, boardId))
                .isEqualTo(alice.userId());
        assertThat(jdbc.queryForObject(
                        "select role from board_members where board_id = ?", String.class, boardId))
                .isEqualTo("owner");
        assertThat(result.getResponse().getContentAsString()).doesNotContain("passwordHash", "avatarKey");
    }

    @Test
    void aFailureWhileCreatingTheOwnerMembershipRollsBackTheBoardAndItsColumns() {
        jdbc.execute("""
                CREATE TRIGGER fail_on_owner_membership BEFORE INSERT ON board_members
                FOR EACH ROW CALL 'com.example.kanban.sharing.FailOnOwnerMembershipTrigger'
                """);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(alice.userId(), null, List.of()));
        try {
            assertThatThrownBy(() -> boardService.create("Atomic board"))
                    .isInstanceOf(JpaSystemException.class)
                    .hasMessageContaining("forced failure while creating the owner membership");
        }
        finally {
            SecurityContextHolder.clearContext();
            jdbc.execute("DROP TRIGGER fail_on_owner_membership");
        }

        assertThat(jdbc.queryForObject("select count(*) from boards", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from board_columns", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from board_members", Integer.class)).isZero();
    }

    @Test
    void listReturnsOnlyOwnedAndSharedBoardsInIdOrderWithRoleAndOwner() throws Exception {
        long aliceFirst = createBoard(alice, "Alice one");
        long aliceSecond = createBoard(alice, "Alice two");
        long bobBoard = createBoard(bob, "Bob one");
        long carolBoard = createBoard(carol, "Carol one");
        addMember(aliceFirst, bob.userId());
        addMember(bobBoard, alice.userId());
        AuthSession dave = auth.signUp("dave", "Dave Empty");

        mockMvc.perform(alice.authorize(get("/api/boards")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].id").value(aliceFirst))
                .andExpect(jsonPath("$[0].name").value("Alice one"))
                .andExpect(jsonPath("$[0].sortMode").value("custom"))
                .andExpect(jsonPath("$[0].role").value("owner"))
                .andExpect(jsonPath("$[0].owner.id").value(alice.userId()))
                .andExpect(jsonPath("$[0].owner.username").value("alice"))
                .andExpect(jsonPath("$[0].owner.displayName").value("Alice Owner"))
                .andExpect(jsonPath("$[0].owner.avatarUrl").value(nullValue()))
                .andExpect(jsonPath("$[0].columns").doesNotExist())
                .andExpect(jsonPath("$[1].id").value(aliceSecond))
                .andExpect(jsonPath("$[1].role").value("owner"))
                .andExpect(jsonPath("$[1].owner.id").value(alice.userId()))
                .andExpect(jsonPath("$[2].id").value(bobBoard))
                .andExpect(jsonPath("$[2].name").value("Bob one"))
                .andExpect(jsonPath("$[2].role").value("member"))
                .andExpect(jsonPath("$[2].owner.id").value(bob.userId()))
                .andExpect(jsonPath("$[2].owner.username").value("bob"))
                .andExpect(jsonPath("$[2].owner.displayName").value("Bob Member"));

        mockMvc.perform(bob.authorize(get("/api/boards")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(aliceFirst))
                .andExpect(jsonPath("$[0].role").value("member"))
                .andExpect(jsonPath("$[0].owner.id").value(alice.userId()))
                .andExpect(jsonPath("$[0].owner.displayName").value("Alice Owner"))
                .andExpect(jsonPath("$[1].id").value(bobBoard))
                .andExpect(jsonPath("$[1].role").value("owner"))
                .andExpect(jsonPath("$[1].owner.id").value(bob.userId()));

        mockMvc.perform(carol.authorize(get("/api/boards")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(carolBoard))
                .andExpect(jsonPath("$[0].role").value("owner"))
                .andExpect(jsonPath("$[0].owner.id").value(carol.userId()));

        mockMvc.perform(dave.authorize(get("/api/boards")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void getBoardReturnsRoleAndOwnerForOwnersAndMembers() throws Exception {
        long boardId = createBoard(alice, "Sprint");
        addMember(boardId, bob.userId());

        mockMvc.perform(alice.authorize(get("/api/boards/{id}", boardId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("owner"))
                .andExpect(jsonPath("$.owner.id").value(alice.userId()))
                .andExpect(jsonPath("$.owner.username").value("alice"))
                .andExpect(jsonPath("$.owner.displayName").value("Alice Owner"))
                .andExpect(jsonPath("$.columns.length()").value(3));

        mockMvc.perform(bob.authorize(get("/api/boards/{id}", boardId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("member"))
                .andExpect(jsonPath("$.owner.id").value(alice.userId()))
                .andExpect(jsonPath("$.owner.username").value("alice"))
                .andExpect(jsonPath("$.owner.displayName").value("Alice Owner"))
                .andExpect(jsonPath("$.columns.length()").value(3));
    }

    @Test
    void getBoardRefusesANonMemberWith403Forbidden() throws Exception {
        long boardId = createBoard(alice, "Private board");

        MvcResult result = mockMvc.perform(carol.authorize(get("/api/boards/{id}", boardId)))
                .andReturn();

        auth.assertForbidden(result);
    }

    @Test
    void getBoardStillReturns404ForAnUnknownBoard() throws Exception {
        mockMvc.perform(alice.authorize(get("/api/boards/{id}", 999_999)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    private long createBoard(AuthSession session, String name) throws Exception {
        String body = mockMvc.perform(session.authorizeWithCsrf(post("/api/boards"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\"}"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(body).get("id").asLong();
    }

    private void addMember(long boardId, long userId) {
        jdbc.update(
                "insert into board_members (board_id, user_id, role) values (?, ?, 'member')",
                boardId,
                userId);
    }

    private int membershipCount(long boardId) {
        return jdbc.queryForObject(
                "select count(*) from board_members where board_id = ?", Integer.class, boardId);
    }
}
