package com.example.kanban.card;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.kanban.support.InvariantAssertions;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CardCreateApiTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    @BeforeEach
    void clearBoards() {
        jdbc.update("delete from boards");
    }

    @Test
    void createCardAppendsAtTheBottomAndStoresEveryField() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long columnId = board.columnId("In Progress");

        postCard(columnId, """
                {"title":"  Write the spec  ","description":"Details","dueDate":"2026-12-20","priority":"high"}""")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.title").value("Write the spec"))
                .andExpect(jsonPath("$.description").value("Details"))
                .andExpect(jsonPath("$.dueDate").value("2026-12-20"))
                .andExpect(jsonPath("$.priority").value("high"))
                .andExpect(jsonPath("$.position").value(0));

        postCard(columnId, """
                {"title":"Second card","priority":"medium"}""")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("Second card"))
                .andExpect(jsonPath("$.priority").value("medium"))
                .andExpect(jsonPath("$.position").value(1));

        assertThat(cardCount(columnId)).isEqualTo(2);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void creatingIntoAFullColumnIsRefusedAndCreatesNothing() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long columnId = board.columnId("In Progress");
        createCard(columnId, "One");
        createCard(columnId, "Two");
        createCard(columnId, "Three");

        postCard(columnId, """
                {"title":"Four","priority":"low"}""")
                .andExpect(status().isConflict())
                .andExpect(content().json("""
                        {"status":409,"code":"WIP_LIMIT_EXCEEDED","message":"Column 'In Progress' is full (3/3).",
                         "columnId":%d,"limit":3,"count":3}""".formatted(columnId),
                        JsonCompareMode.STRICT));

        assertThat(cardCount(columnId)).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void creatingIntoAColumnWithOneFreeSlotSucceeds() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long columnId = board.columnId("In Progress");
        createCard(columnId, "One");
        createCard(columnId, "Two");

        postCard(columnId, """
                {"title":"Three","priority":"urgent"}""")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.position").value(2));

        assertThat(cardCount(columnId)).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void extraBodyPropertiesAreIgnoredAndCannotBypassTheLimit() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long columnId = board.columnId("In Progress");
        createCard(columnId, "One");
        createCard(columnId, "Two");

        postCard(columnId, """
                {"title":"Three","priority":"low","position":0,"columnId":1,"force":true}""")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.position").value(2));

        postCard(columnId, """
                {"title":"Four","priority":"low","position":0,"force":true}""")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WIP_LIMIT_EXCEEDED"));

        assertThat(cardCount(columnId)).isEqualTo(3);
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void createCardRejectsABlankTitle() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long columnId = board.columnId("In Progress");

        postCard(columnId, """
                {"title":"   ","priority":"medium"}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(cardCount(columnId)).isZero();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void createCardRejectsATitleLongerThanOneHundredTwentyCharacters() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long columnId = board.columnId("In Progress");
        String title = "a".repeat(121);

        postCard(columnId, "{\"title\":\"" + title + "\",\"priority\":\"medium\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(cardCount(columnId)).isZero();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void createCardAcceptsTheLongestValidTitleAndDescription() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long columnId = board.columnId("In Progress");
        String title = "a".repeat(120);
        String description = "d".repeat(2000);

        postCard(columnId, "{\"title\":\"" + title + "\",\"description\":\"" + description
                + "\",\"priority\":\"medium\"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value(title))
                .andExpect(jsonPath("$.description").value(description));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void createCardRejectsADescriptionLongerThanTwoThousandCharacters() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long columnId = board.columnId("In Progress");
        String description = "d".repeat(2001);

        postCard(columnId, "{\"title\":\"Card\",\"description\":\"" + description
                + "\",\"priority\":\"medium\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(cardCount(columnId)).isZero();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void createCardRejectsAMissingPriority() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long columnId = board.columnId("In Progress");

        postCard(columnId, """
                {"title":"No priority"}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(cardCount(columnId)).isZero();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void createCardRejectsAnUnknownPriority() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long columnId = board.columnId("In Progress");

        postCard(columnId, """
                {"title":"Card","priority":"blocker"}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(cardCount(columnId)).isZero();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void createCardRejectsAMalformedDueDate() throws Exception {
        BoardFixture board = createBoard("Sprint");
        long columnId = board.columnId("In Progress");

        postCard(columnId, """
                {"title":"Card","dueDate":"20-12-2026","priority":"medium"}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(cardCount(columnId)).isZero();
        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    @Test
    void createCardInAnUnknownColumnReturns404() throws Exception {
        BoardFixture board = createBoard("Sprint");

        postCard(999_999L, """
                {"title":"Orphan","priority":"medium"}""")
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Column 999999 not found"}""",
                        JsonCompareMode.STRICT));

        InvariantAssertions.assertInvariants(jdbc, board.id());
    }

    private ResultActions postCard(long columnId, String json) throws Exception {
        return mockMvc.perform(post("/api/columns/{columnId}/cards", columnId)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    private void createCard(long columnId, String title) throws Exception {
        postCard(columnId, "{\"title\":\"" + title + "\",\"priority\":\"medium\"}")
                .andExpect(status().isCreated());
    }

    private BoardFixture createBoard(String name) throws Exception {
        String body = mockMvc.perform(post("/api/boards")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\"}"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        JsonNode node = objectMapper.readTree(body);
        Map<String, Long> columns = new LinkedHashMap<>();
        node.get("columns").forEach(column ->
                columns.put(column.get("name").asString(), column.get("id").asLong()));
        return new BoardFixture(node.get("id").asLong(), columns);
    }

    private int cardCount(long columnId) {
        return jdbc.queryForObject(
                "select count(*) from cards where column_id = ?", Integer.class, columnId);
    }

    private record BoardFixture(long id, Map<String, Long> columnIds) {

        long columnId(String name) {
            Long id = columnIds.get(name);
            assertThat(id).as("board has a column named '%s'", name).isNotNull();
            return id;
        }
    }
}
