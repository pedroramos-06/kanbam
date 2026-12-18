package com.example.kanban.column;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ColumnCreateDeleteApiTest {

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
    void createTrimsTheNameAndAppendsTheColumnLastWithNoCards() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        String body = api.postColumn(board.id(), """
                {"name":"  Review  ","wipLimit":4}""")
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        JsonNode created = objectMapper.readTree(body);
        long review = created.get("id").asLong();
        assertThat(created)
                .as("the create response carries exactly the column fields")
                .isEqualTo(objectMapper.readTree(
                        "{\"id\":" + review + ",\"name\":\"Review\",\"wipLimit\":4}"));
        assertThat(api.wipLimitInColumn(review)).isEqualTo(4);
        assertThat(api.cardCount(review)).isZero();

        mockMvc.perform(owner.authorize(get("/api/boards/{id}", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns.length()").value(4))
                .andExpect(jsonPath("$.columns[3].id").value(review))
                .andExpect(jsonPath("$.columns[3].name").value("Review"))
                .andExpect(jsonPath("$.columns[3].wipLimit").value(4))
                .andExpect(jsonPath("$.columns[3].cards").isEmpty());

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 99})
    void boundaryWipLimitsAreAccepted(int wipLimit) throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.postColumn(board.id(), "{\"name\":\"Review\",\"wipLimit\":" + wipLimit + "}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.wipLimit").value(wipLimit));

        assertThat(api.wipLimitInColumn(api.columnIdByName(board.id(), "Review")))
                .isEqualTo(wipLimit);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void aCreatedColumnEnforcesItsOwnWipLimit() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        api.postColumn(board.id(), """
                {"name":"Review","wipLimit":1}""")
                .andExpect(status().isCreated());
        long review = api.columnIdByName(board.id(), "Review");

        api.createCard(review, "Only one");

        api.postCard(review, "{\"title\":\"Too many\",\"priority\":\"medium\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WIP_LIMIT_EXCEEDED"))
                .andExpect(jsonPath("$.columnId").value(review))
                .andExpect(jsonPath("$.limit").value(1))
                .andExpect(jsonPath("$.count").value(1));

        assertThat(api.cardCount(review)).isEqualTo(1);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"wipLimit\":4}",
            "{\"name\":\"   \",\"wipLimit\":4}",
            "{\"name\":\"Review\"}",
            "{\"name\":\"Review\",\"wipLimit\":0}",
            "{\"name\":\"Review\",\"wipLimit\":100}",
            "{\"name\":\"Review\",\"wipLimit\":1.5}",
            "{\"name\":\"Review\",\"wipLimit\":\"3\"}"
    })
    void invalidCreateRequestsAreRefusedAndCreateNothing(String body) throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.postColumn(board.id(), body)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.columnCountOnBoard(board.id())).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void aNameLongerThanFortyCharactersIsRefused() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.postColumn(board.id(), "{\"name\":\"" + "a".repeat(41) + "\",\"wipLimit\":4}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(api.columnCountOnBoard(board.id())).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void creatingOnAnUnknownBoardReturns404() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.postColumn(999_999L, """
                {"name":"Review","wipLimit":4}""")
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Board 999999 not found"}""",
                        JsonCompareMode.STRICT));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void extraBodyPropertiesAreIgnoredAndCannotBypassTheLimitRules() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.postColumn(board.id(), """
                {"name":"Review","wipLimit":4,"force":true,"unlimited":true,"position":0,"cards":[]}""")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.wipLimit").value(4));

        long review = api.columnIdByName(board.id(), "Review");
        assertThat(api.wipLimitInColumn(review)).isEqualTo(4);
        assertThat(api.columnCountOnBoard(board.id())).isEqualTo(4);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void deleteRemovesTheColumnAndItsCards() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long done = board.columnId("Done");
        api.createCard(toDo, "Stays in To Do");
        api.createCard(inProgress, "Goes with the column");
        api.createCard(inProgress, "Also goes");
        api.createCard(done, "Stays in Done");

        api.deleteColumn(inProgress)
                .andExpect(status().isNoContent());

        assertThat(api.columnCountOnBoard(board.id())).isEqualTo(2);
        assertThat(api.cardCount(inProgress)).isZero();
        assertThat(api.titlesInColumn(toDo)).containsExactly("Stays in To Do");
        assertThat(api.titlesInColumn(done)).containsExactly("Stays in Done");

        mockMvc.perform(owner.authorize(get("/api/boards/{id}", board.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns.length()").value(2))
                .andExpect(jsonPath("$.columns[0].name").value("To Do"))
                .andExpect(jsonPath("$.columns[1].name").value("Done"));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void deleteLeavesTheOtherColumnsCardsAndPositionsUntouched() throws Exception {
        BoardFixture board = api.createBoard("Sprint");
        long toDo = board.columnId("To Do");
        long inProgress = board.columnId("In Progress");
        long done = board.columnId("Done");
        api.createCard(toDo, "First");
        api.createCard(toDo, "Second");
        api.createCard(inProgress, "Middle");
        api.createCard(done, "Last");

        api.deleteColumn(inProgress)
                .andExpect(status().isNoContent());

        assertThat(api.titlesInColumn(toDo)).containsExactly("First", "Second");
        assertThat(api.positionsInColumn(toDo)).containsExactly(0, 1);
        assertThat(api.titlesInColumn(done)).containsExactly("Last");
        assertThat(api.positionsInColumn(done)).containsExactly(0);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void deletingAnUnknownColumnReturns404() throws Exception {
        BoardFixture board = api.createBoard("Sprint");

        api.deleteColumn(999_999L)
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Column 999999 not found"}""",
                        JsonCompareMode.STRICT));

        assertThat(api.columnCountOnBoard(board.id())).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }
}
