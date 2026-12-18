package com.example.kanban.sharing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.support.AuthTestSupport;
import com.example.kanban.support.AuthTestSupport.AuthSession;
import com.example.kanban.support.InvariantAssertions;
import com.example.kanban.support.MockMvcBoardApi;
import com.example.kanban.support.MockMvcBoardApi.BoardFixture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.ObjectMapper;

/**
 * SHARE-4, SHARE-5, SHARE-9, SHARE-10 (member removal/leave part), SHARE-11
 * and SHARE-12: the member management API lists members owner-first for owner
 * and members, lets only the owner add and remove members, lets a member leave,
 * refuses duplicate/unknown/owner edge cases with the specified error codes, and
 * leaves board visibility and WIP invariants consistent.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MemberApiTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    private AuthTestSupport auth;

    private AuthSession owner;

    private AuthSession member;

    private AuthSession outsider;

    private MockMvcBoardApi ownerApi;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        auth = new AuthTestSupport(mockMvc, objectMapper);
        owner = auth.signUp("owner", "Owner Example");
        member = auth.signUp("member", "Member Example");
        outsider = auth.signUp("outsider", "Outsider Example");
        ownerApi = new MockMvcBoardApi(mockMvc, objectMapper, jdbc, owner);
    }

    @Test
    void listReturnsOwnerFirstThenMembersByDisplayNameAndIdToOwnerAndMembers() throws Exception {
        BoardFixture board = ownerApi.createBoard("Shared board");
        AuthSession zara = auth.signUp("zara", "Zara");
        AuthSession aliceFirst = auth.signUp("alice_one", "Alice");
        AuthSession aliceSecond = auth.signUp("alice_two", "Alice");
        postMember(owner, board.id(), aliceSecond.userId())
                .andExpect(status().isCreated());
        postMember(owner, board.id(), zara.userId())
                .andExpect(status().isCreated());
        postMember(owner, board.id(), aliceFirst.userId())
                .andExpect(status().isCreated());
        postMember(owner, board.id(), member.userId())
                .andExpect(status().isCreated());

        mockMvc.perform(owner.authorize(get("/api/boards/{id}/members", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(5))
                .andExpect(jsonPath("$[0].userId").value(owner.userId()))
                .andExpect(jsonPath("$[0].username").value("owner"))
                .andExpect(jsonPath("$[0].displayName").value("Owner Example"))
                .andExpect(jsonPath("$[0].avatarUrl").value(nullValue()))
                .andExpect(jsonPath("$[0].role").value("owner"))
                .andExpect(jsonPath("$[1].userId").value(aliceFirst.userId()))
                .andExpect(jsonPath("$[1].role").value("member"))
                .andExpect(jsonPath("$[2].userId").value(aliceSecond.userId()))
                .andExpect(jsonPath("$[3].userId").value(member.userId()))
                .andExpect(jsonPath("$[3].username").value("member"))
                .andExpect(jsonPath("$[3].displayName").value("Member Example"))
                .andExpect(jsonPath("$[3].role").value("member"))
                .andExpect(jsonPath("$[4].userId").value(zara.userId()))
                .andExpect(jsonPath("$[4].role").value("member"));

        MvcResult asMember = mockMvc.perform(
                        member.authorize(get("/api/boards/{id}/members", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(5))
                .andExpect(jsonPath("$[0].role").value("owner"))
                .andReturn();
        assertThat(asMember.getResponse().getContentAsString())
                .doesNotContain("passwordHash", "avatarKey");
    }

    @Test
    void memberListShowsAvatarUrlWhenSetAndRefusesNonMembersAndUnknownBoards() throws Exception {
        BoardFixture board = ownerApi.createBoard("Shared board");
        AuthSession withAvatar = auth.signUp("avataruser", "Avatar User");
        postMember(owner, board.id(), withAvatar.userId()).andExpect(status().isCreated());
        jdbc.update("update users set avatar_key = ? where id = ?", "avatar.png", withAvatar.userId());

        mockMvc.perform(owner.authorize(get("/api/boards/{id}/members", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[1].userId").value(withAvatar.userId()))
                .andExpect(jsonPath("$[1].avatarUrl")
                        .value("/api/users/" + withAvatar.userId() + "/avatar"));

        auth.assertForbidden(mockMvc.perform(
                        outsider.authorize(get("/api/boards/{id}/members", board.id())))
                .andReturn());
        mockMvc.perform(outsider.authorize(get("/api/boards/{id}/members", 999_999)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void ownerAddsRegisteredUserWhoThenSeesAndOpensTheBoard() throws Exception {
        BoardFixture board = ownerApi.createBoard("Shared board");

        postMember(owner, board.id(), outsider.userId())
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.userId").value(outsider.userId()))
                .andExpect(jsonPath("$.username").value("outsider"))
                .andExpect(jsonPath("$.displayName").value("Outsider Example"))
                .andExpect(jsonPath("$.avatarUrl").value(nullValue()))
                .andExpect(jsonPath("$.role").value("member"));

        assertThat(membershipRole(board.id(), outsider.userId())).isEqualTo("member");
        assertThat(membershipCount(board.id())).isEqualTo(2);

        mockMvc.perform(outsider.authorize(get("/api/boards")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(board.id()))
                .andExpect(jsonPath("$[0].role").value("member"))
                .andExpect(jsonPath("$[0].owner.id").value(owner.userId()));
        mockMvc.perform(outsider.authorize(get("/api/boards/{id}", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("member"))
                .andExpect(jsonPath("$.columns.length()").value(3));
        mockMvc.perform(outsider.authorize(get("/api/boards/{id}/members", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void addingOwnerOrExistingMemberReturns409AndUnknownOrInvalidUserReturns400() throws Exception {
        BoardFixture board = ownerApi.createBoard("Shared board");
        postMember(owner, board.id(), member.userId()).andExpect(status().isCreated());

        assertError(postMember(owner, board.id(), owner.userId()).andReturn(), 409, "ALREADY_MEMBER");
        assertError(postMember(owner, board.id(), member.userId()).andReturn(), 409, "ALREADY_MEMBER");
        assertError(postMember(owner, board.id(), 999_999).andReturn(), 400, "VALIDATION_FAILED");
        assertError(postMemberJson(owner, board.id(), "{}").andReturn(), 400, "VALIDATION_FAILED");
        assertError(postMemberJson(owner, board.id(), "{\"userId\":null}").andReturn(),
                400, "VALIDATION_FAILED");
        assertError(postMemberJson(owner, board.id(), "{\"userId\":\"abc\"}").andReturn(),
                400, "VALIDATION_FAILED");

        assertThat(membershipCount(board.id())).isEqualTo(2);
    }

    @Test
    void onlyTheOwnerCanAddMembersAndUnknownBoardIs404() throws Exception {
        BoardFixture board = ownerApi.createBoard("Shared board");

        auth.assertForbidden(postMember(member, board.id(), outsider.userId()).andReturn());
        auth.assertForbidden(postMember(outsider, board.id(), outsider.userId()).andReturn());
        assertThat(membershipCount(board.id())).isEqualTo(1);

        mockMvc.perform(outsider.authorizeWithCsrf(post("/api/boards/{id}/members", 999_999))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":" + outsider.userId() + "}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void ownerRemovesMemberWhoThenLosesAccessAndVisibility() throws Exception {
        BoardFixture board = ownerApi.createBoard("Shared board");
        postMember(owner, board.id(), member.userId()).andExpect(status().isCreated());
        long cardId = createCard(new MockMvcBoardApi(mockMvc, objectMapper, jdbc, member),
                board.columnId("To Do"), "Member card");

        auth.assertForbidden(deleteMember(member, board.id(), outsider.userId()).andReturn());
        auth.assertForbidden(deleteMember(outsider, board.id(), member.userId()).andReturn());
        assertThat(membershipCount(board.id())).isEqualTo(2);

        assertError(deleteMember(owner, board.id(), outsider.userId()).andReturn(), 404, "NOT_FOUND");
        assertError(deleteMember(owner, 999_999, member.userId()).andReturn(), 404, "NOT_FOUND");
        assertError(deleteMember(owner, board.id(), owner.userId()).andReturn(),
                400, "VALIDATION_FAILED");
        assertThat(membershipRole(board.id(), owner.userId())).isEqualTo("owner");

        deleteMember(owner, board.id(), member.userId()).andExpect(status().isNoContent());

        assertThat(membershipCount(board.id())).isEqualTo(1);
        auth.assertForbidden(mockMvc.perform(
                        member.authorize(get("/api/boards/{id}", board.id())))
                .andReturn());
        mockMvc.perform(member.authorize(get("/api/boards")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(owner.authorize(get("/api/boards/{id}/members", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].userId").value(owner.userId()));
        assertThat(jdbc.queryForObject("select count(*) from cards where id = ?", Integer.class, cardId))
                .isEqualTo(1);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void memberLeavesBoardAndLosesAccessWhileOwnerCannotLeave() throws Exception {
        BoardFixture board = ownerApi.createBoard("Shared board");
        postMember(owner, board.id(), member.userId()).andExpect(status().isCreated());
        long cardId = createCard(new MockMvcBoardApi(mockMvc, objectMapper, jdbc, member),
                board.columnId("To Do"), "Member card");

        assertError(leaveBoard(owner, board.id()).andReturn(), 400, "VALIDATION_FAILED");
        assertThat(membershipRole(board.id(), owner.userId())).isEqualTo("owner");
        auth.assertForbidden(leaveBoard(outsider, board.id()).andReturn());

        leaveBoard(member, board.id()).andExpect(status().isNoContent());

        assertThat(membershipCount(board.id())).isEqualTo(1);
        auth.assertForbidden(mockMvc.perform(
                        member.authorize(get("/api/boards/{id}", board.id())))
                .andReturn());
        mockMvc.perform(member.authorize(get("/api/boards")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(owner.authorize(get("/api/boards/{id}/members", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
        auth.assertForbidden(leaveBoard(member, board.id()).andReturn());
        assertThat(jdbc.queryForObject("select count(*) from cards where id = ?", Integer.class, cardId))
                .isEqualTo(1);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void unknownBoardIs404ForLeaveAndOwnerRemoval() throws Exception {
        assertError(leaveBoard(owner, 999_999).andReturn(), 404, "NOT_FOUND");
        assertError(leaveBoard(outsider, 999_999).andReturn(), 404, "NOT_FOUND");
        assertError(deleteMember(owner, 999_999, member.userId()).andReturn(), 404, "NOT_FOUND");
    }

    @Test
    void deletingTheBoardCascadesToItsMemberships() throws Exception {
        BoardFixture board = ownerApi.createBoard("Shared board");
        postMember(owner, board.id(), member.userId()).andExpect(status().isCreated());
        assertThat(membershipCount(board.id())).isEqualTo(2);

        ownerApi.deleteBoard(board.id()).andExpect(status().isNoContent());

        assertThat(membershipCount(board.id())).isZero();
    }

    private ResultActions postMember(AuthSession session, long boardId, long userId) throws Exception {
        return postMemberJson(session, boardId, "{\"userId\":" + userId + "}");
    }

    private ResultActions postMemberJson(AuthSession session, long boardId, String json) throws Exception {
        return mockMvc.perform(session.authorizeWithCsrf(post("/api/boards/{id}/members", boardId))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    private ResultActions deleteMember(AuthSession session, long boardId, long userId) throws Exception {
        return mockMvc.perform(session.authorizeWithCsrf(
                delete("/api/boards/{id}/members/{userId}", boardId, userId)));
    }

    private ResultActions leaveBoard(AuthSession session, long boardId) throws Exception {
        return mockMvc.perform(session.authorizeWithCsrf(
                delete("/api/boards/{id}/members/me", boardId)));
    }

    private long createCard(MockMvcBoardApi api, long columnId, String title) throws Exception {
        return api.createCard(columnId, title);
    }

    private void assertError(MvcResult result, int status, String code) throws Exception {
        assertThat(result.getResponse().getStatus()).as("status").isEqualTo(status);
        assertThat(result.getResponse().getContentType())
                .as("content type")
                .startsWith(MediaType.APPLICATION_JSON_VALUE);
        var body = objectMapper.readTree(result.getResponse().getContentAsString());
        assertThat(body.get("status").asInt()).as("body status").isEqualTo(status);
        assertThat(body.get("code").asString()).as("body code").isEqualTo(code);
        assertThat(body.get("message").asString()).as("body message").isNotBlank();
    }

    private int membershipCount(long boardId) {
        return jdbc.queryForObject(
                "select count(*) from board_members where board_id = ?", Integer.class, boardId);
    }

    private String membershipRole(long boardId, long userId) {
        return jdbc.queryForObject(
                "select role from board_members where board_id = ? and user_id = ?",
                String.class,
                boardId,
                userId);
    }
}
