package com.example.kanban.column;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.support.AuthTestSupport;
import com.example.kanban.support.AuthTestSupport.AuthSession;
import com.example.kanban.support.InvariantAssertions;
import com.example.kanban.support.MockMvcBoardApi;
import com.example.kanban.support.MockMvcBoardApi.BoardFixture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ColumnPatchApiTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    private AuthSession owner;

    private MockMvcBoardApi api;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        owner = new AuthTestSupport(mockMvc, objectMapper, jdbc).signUp("owner");
        api = new MockMvcBoardApi(mockMvc, objectMapper, jdbc, owner);
    }

    @Test
    void renameAndLimitChangeReturnTheUpdatedColumn() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");

        api.patchColumn(toDo, """
                {"name":"  Backlog  ","wipLimit":12}""")
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        {"id":%d,"name":"Backlog","wipLimit":12}""".formatted(toDo),
                        JsonCompareMode.STRICT));

        assertThat(api.columnName(toDo)).isEqualTo("Backlog");
        assertThat(api.wipLimitInColumn(toDo)).isEqualTo(12);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void raisingTheLimitAlwaysSucceeds() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "One");
        api.createCard(inProgress, "Two");
        api.createCard(inProgress, "Three");

        api.patchColumn(inProgress, """
                {"name":"In Progress","wipLimit":5}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.wipLimit").value(5));

        assertThat(api.wipLimitInColumn(inProgress)).isEqualTo(5);
        assertThat(api.cardCount(inProgress)).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void settingTheLimitEqualToTheCardCountSucceeds() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "One");
        api.createCard(inProgress, "Two");

        api.patchColumn(inProgress, """
                {"name":"In Progress","wipLimit":2}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.wipLimit").value(2));

        assertThat(api.wipLimitInColumn(inProgress)).isEqualTo(2);
        assertThat(api.cardCount(inProgress)).isEqualTo(2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void loweringTheLimitBelowTheCardCountIsRefusedAndKeepsTheOldLimit() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "One");
        api.createCard(inProgress, "Two");
        api.createCard(inProgress, "Three");

        api.patchColumn(inProgress, """
                {"name":"Renamed","wipLimit":2}""")
                .andExpect(status().isConflict())
                .andExpect(content().json("""
                        {"status":409,"code":"LIMIT_BELOW_CARD_COUNT",
                         "message":"Column 'In Progress' holds 3 cards; the WIP limit cannot be lower than 3.",
                         "columnId":%d,"limit":2,"count":3}""".formatted(inProgress),
                        JsonCompareMode.STRICT));

        assertThat(api.wipLimitInColumn(inProgress)).isEqualTo(3);
        assertThat(api.columnName(inProgress)).isEqualTo("In Progress");
        assertThat(api.cardCount(inProgress)).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void aForceFlagCannotBypassTheLimitCheck() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long inProgress = board.columnId("In Progress");
        api.createCard(inProgress, "One");
        api.createCard(inProgress, "Two");
        api.createCard(inProgress, "Three");

        api.patchColumn(inProgress, """
                {"name":"In Progress","wipLimit":2,"force":true,"count":0,"limit":99}""")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LIMIT_BELOW_CARD_COUNT"));

        assertThat(api.wipLimitInColumn(inProgress)).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "100", "1.5", "\"3\"", "\"three\""})
    void invalidWipLimitValuesAreRefused(String wipLimit) throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");

        api.patchColumn(toDo, "{\"name\":\"Backlog\",\"wipLimit\":" + wipLimit + "}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.wipLimitInColumn(toDo)).isEqualTo(10);
        assertThat(api.columnName(toDo)).isEqualTo("To Do");
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void theLongestValidNameIsAccepted() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        String name = "a".repeat(40);

        api.patchColumn(toDo, "{\"name\":\"" + name + "\",\"wipLimit\":5}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value(name));

        assertThat(api.columnName(toDo)).isEqualTo(name);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 99})
    void boundaryWipLimitsAreAccepted(int wipLimit) throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");

        api.patchColumn(toDo, "{\"name\":\"To Do\",\"wipLimit\":" + wipLimit + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.wipLimit").value(wipLimit));

        assertThat(api.wipLimitInColumn(toDo)).isEqualTo(wipLimit);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void aBlankNameIsRefused() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");

        api.patchColumn(toDo, """
                {"name":"   ","wipLimit":5}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.columnName(toDo)).isEqualTo("To Do");
        assertThat(api.wipLimitInColumn(toDo)).isEqualTo(10);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void aNameLongerThanFortyCharactersIsRefused() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");

        api.patchColumn(toDo, "{\"name\":\"" + "a".repeat(41) + "\",\"wipLimit\":5}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.columnName(toDo)).isEqualTo("To Do");
        assertThat(api.wipLimitInColumn(toDo)).isEqualTo(10);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"name\":\"Only a name\"}", "{\"wipLimit\":5}", "{}"})
    void bothNameAndWipLimitAreRequired(String body) throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");

        api.patchColumn(toDo, body)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.columnName(toDo)).isEqualTo("To Do");
        assertThat(api.wipLimitInColumn(toDo)).isEqualTo(10);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void anUnknownColumnReturns404() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.patchColumn(999_999L, """
                {"name":"Ghost","wipLimit":5}""")
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Column 999999 not found"}""",
                        JsonCompareMode.STRICT));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }
}
