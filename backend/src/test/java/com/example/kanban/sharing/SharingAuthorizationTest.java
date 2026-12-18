package com.example.kanban.sharing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

/**
 * SHARE-3, SHARE-6, SHARE-7 and SHARE-8: every board, column and card endpoint
 * enforces the sharing role matrix. Non-members get 403 FORBIDDEN, unknown
 * resources get 404 NOT_FOUND, members can change the sort mode and work with
 * cards subject to the unchanged WIP rules, and owner-only actions are refused
 * for members without changing anything.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SharingAuthorizationTest {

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

    private MockMvcBoardApi memberApi;

    private MockMvcBoardApi outsiderApi;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        auth = new AuthTestSupport(mockMvc, objectMapper);
        owner = auth.signUp("owner", "Owner Example");
        member = auth.signUp("member", "Member Example");
        outsider = auth.signUp("outsider", "Outsider Example");
        ownerApi = new MockMvcBoardApi(mockMvc, objectMapper, jdbc, owner);
        memberApi = new MockMvcBoardApi(mockMvc, objectMapper, jdbc, member);
        outsiderApi = new MockMvcBoardApi(mockMvc, objectMapper, jdbc, outsider);
    }

    @Test
    void boardReadAndSortModeFollowTheRoleMatrix() throws Exception {
        BoardFixture board = sharedBoard("Shared board");

        mockMvc.perform(member.authorize(get("/api/boards/{id}", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("member"))
                .andExpect(jsonPath("$.owner.id").value(owner.userId()));
        assertForbidden(mockMvc.perform(outsider.authorize(get("/api/boards/{id}", board.id()))).andReturn());
        mockMvc.perform(outsider.authorize(get("/api/boards/{id}", 999_999)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        memberApi.patchBoard(board.id(), """
                        {"sortMode":"priority"}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sortMode").value("priority"))
                .andExpect(jsonPath("$.name").value("Shared board"))
                .andExpect(jsonPath("$.role").value("member"));

        assertForbidden(memberApi.patchBoard(board.id(), """
                        {"name":"Hijacked"}""")
                .andReturn());
        assertThat(ownerApi.boardName(board.id())).isEqualTo("Shared board");

        assertForbidden(memberApi.patchBoard(board.id(), """
                        {"name":"Hijacked","sortMode":"date"}""")
                .andReturn());
        assertThat(ownerApi.boardName(board.id())).isEqualTo("Shared board");
        assertThat(storedSortMode(board.id())).isEqualTo("priority");

        assertForbidden(outsiderApi.patchBoard(board.id(), """
                        {"sortMode":"date"}""")
                .andReturn());
        assertThat(storedSortMode(board.id())).isEqualTo("priority");

        outsiderApi.patchBoard(999_999, """
                        {"sortMode":"date"}""")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void onlyTheOwnerCanDeleteTheBoard() throws Exception {
        BoardFixture board = sharedBoard("Shared board");

        assertForbidden(memberApi.deleteBoard(board.id()).andReturn());
        assertForbidden(outsiderApi.deleteBoard(board.id()).andReturn());
        assertThat(ownerApi.boardName(board.id())).isEqualTo("Shared board");

        memberApi.deleteBoard(999_999)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        ownerApi.deleteBoard(board.id())
                .andExpect(status().isNoContent());
        assertThat(ownerApi.boardCount()).isZero();
    }

    @Test
    void onlyTheOwnerCanManageColumnsAndWipLimits() throws Exception {
        BoardFixture board = sharedBoard("Shared board");
        long toDo = board.columnId("To Do");

        assertForbidden(memberApi.postColumn(board.id(), """
                        {"name":"Review","wipLimit":2}""")
                .andReturn());
        assertForbidden(outsiderApi.postColumn(board.id(), """
                        {"name":"Review","wipLimit":2}""")
                .andReturn());
        assertThat(memberApi.columnCountOnBoard(board.id())).isEqualTo(3);

        outsiderApi.postColumn(999_999, """
                        {"name":"Review","wipLimit":2}""")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        long review = objectMapper.readTree(ownerApi.postColumn(board.id(), """
                        {"name":"Review","wipLimit":4}""")
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
                .get("id")
                .asLong();

        assertForbidden(memberApi.patchColumn(review, """
                        {"name":"Renamed","wipLimit":2}""")
                .andReturn());
        assertThat(memberApi.columnName(review)).isEqualTo("Review");
        assertThat(memberApi.wipLimitInColumn(review)).isEqualTo(4);

        assertForbidden(outsiderApi.patchColumn(review, """
                        {"name":"Renamed","wipLimit":2}""")
                .andReturn());
        assertThat(memberApi.columnName(review)).isEqualTo("Review");

        assertForbidden(memberApi.deleteColumn(review).andReturn());
        assertForbidden(outsiderApi.deleteColumn(review).andReturn());
        assertThat(memberApi.columnCountOnBoard(board.id())).isEqualTo(4);

        memberApi.patchColumn(999_999, """
                        {"name":"Ghost","wipLimit":2}""")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        memberApi.deleteColumn(999_999)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        ownerApi.patchColumn(review, """
                        {"name":"Review done","wipLimit":2}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Review done"))
                .andExpect(jsonPath("$.wipLimit").value(2));
        ownerApi.deleteColumn(review)
                .andExpect(status().isNoContent());
        assertThat(memberApi.columnCountOnBoard(board.id())).isEqualTo(3);
        assertThat(memberApi.columnName(toDo)).isEqualTo("To Do");

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void membersCanWorkWithCardsSubjectToTheUnchangedWipRules() throws Exception {
        BoardFixture board = sharedBoard("Shared board");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");

        long first = createCard(memberApi, toDo, "First");
        long second = createCard(memberApi, toDo, "Second");

        memberApi.patchCard(first, """
                        {"title":"Edited","priority":"high"}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Edited"));

        memberApi.move(first, "{\"targetColumnId\":" + toDo + ",\"targetIndex\":1}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("member"));
        assertThat(memberApi.titlesInColumn(toDo)).containsExactly("Second", "Edited");
        assertThat(memberApi.positionsInColumn(toDo)).containsExactly(0, 1);

        memberApi.move(first, "{\"targetColumnId\":" + inProgress + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("member"));
        assertThat(cardColumn(first)).isEqualTo(inProgress);

        memberApi.deleteCard(second)
                .andExpect(status().isNoContent());
        assertThat(memberApi.cardCount(toDo)).isZero();

        createCard(memberApi, inProgress, "Second in progress");
        createCard(memberApi, inProgress, "Third in progress");
        long waiting = createCard(memberApi, toDo, "Waiting");

        memberApi.postCard(inProgress, """
                        {"title":"Overflow","priority":"medium"}""")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WIP_LIMIT_EXCEEDED"));
        memberApi.move(waiting, "{\"targetColumnId\":" + inProgress + "}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WIP_LIMIT_EXCEEDED"));

        assertThat(memberApi.cardCount(inProgress)).isEqualTo(3);
        assertThat(cardColumn(waiting)).isEqualTo(toDo);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void nonMembersCannotTouchCardsAndUnknownResourcesReturn404() throws Exception {
        BoardFixture board = sharedBoard("Shared board");
        long toDo = board.columnId("To Do");
        long done = board.columnId("Done");
        long cardId = createCard(ownerApi, toDo, "Protected");

        assertForbidden(outsiderApi.postCard(toDo, """
                        {"title":"Intruder","priority":"medium"}""")
                .andReturn());
        assertThat(ownerApi.cardCount(toDo)).isEqualTo(1);

        assertForbidden(outsiderApi.patchCard(cardId, """
                        {"title":"Hijacked","priority":"high"}""")
                .andReturn());
        assertThat(cardTitle(cardId)).isEqualTo("Protected");

        assertForbidden(outsiderApi.move(cardId, "{\"targetColumnId\":" + done + "}")
                .andReturn());
        assertThat(cardColumn(cardId)).isEqualTo(toDo);

        assertForbidden(outsiderApi.deleteCard(cardId).andReturn());
        assertThat(ownerApi.cardCount(toDo)).isEqualTo(1);

        outsiderApi.postCard(999_999, """
                        {"title":"Ghost","priority":"medium"}""")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        outsiderApi.patchCard(999_999, """
                        {"title":"Ghost","priority":"medium"}""")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        outsiderApi.move(999_999, "{\"targetColumnId\":" + done + "}")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        outsiderApi.deleteCard(999_999)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    private BoardFixture sharedBoard(String name) throws Exception {
        BoardFixture board = ownerApi.createBoard(name);
        jdbc.update(
                "insert into board_members (board_id, user_id, role) values (?, ?, 'member')",
                board.id(),
                member.userId());
        return board;
    }

    private long createCard(MockMvcBoardApi api, long columnId, String title) throws Exception {
        return objectMapper.readTree(api.postCard(columnId, """
                        {"title":"%s","priority":"medium"}""".formatted(title))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
                .get("id")
                .asLong();
    }

    private void assertForbidden(MvcResult result) throws Exception {
        auth.assertForbidden(result);
    }

    private String storedSortMode(long boardId) {
        return jdbc.queryForObject(
                "select sort_mode from boards where id = ?", String.class, boardId);
    }

    private long cardColumn(long cardId) {
        return jdbc.queryForObject(
                "select column_id from cards where id = ?", Long.class, cardId);
    }

    private String cardTitle(long cardId) {
        return jdbc.queryForObject(
                "select title from cards where id = ?", String.class, cardId);
    }
}
