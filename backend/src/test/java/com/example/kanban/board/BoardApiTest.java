package com.example.kanban.board;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BoardApiTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private BoardService boardService;

    @Autowired
    private ObjectMapper objectMapper;

    private AuthSession owner;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("delete from boards");
        jdbc.update("delete from users");
        owner = new AuthTestSupport(mockMvc, objectMapper).signUp("owner");
    }

    @Test
    void createBoardTrimsTheNameAndCreatesTheThreeDefaultColumnsInOrder() throws Exception {
        mockMvc.perform(owner.authorizeWithCsrf(post("/api/boards"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"  Sprint  \"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.name").value("Sprint"))
                .andExpect(jsonPath("$.sortMode").value("custom"))
                .andExpect(jsonPath("$.role").value("owner"))
                .andExpect(jsonPath("$.owner.id").value(owner.userId()))
                .andExpect(jsonPath("$.owner.username").value("owner"))
                .andExpect(jsonPath("$.columns.length()").value(3))
                .andExpect(jsonPath("$.columns[0].name").value("To Do"))
                .andExpect(jsonPath("$.columns[0].wipLimit").value(10))
                .andExpect(jsonPath("$.columns[0].cards").isEmpty())
                .andExpect(jsonPath("$.columns[1].name").value("In Progress"))
                .andExpect(jsonPath("$.columns[1].wipLimit").value(3))
                .andExpect(jsonPath("$.columns[1].cards").isEmpty())
                .andExpect(jsonPath("$.columns[2].name").value("Done"))
                .andExpect(jsonPath("$.columns[2].wipLimit").value(10))
                .andExpect(jsonPath("$.columns[2].cards").isEmpty());
    }

    @Test
    void createBoardRejectsABlankName() throws Exception {
        mockMvc.perform(owner.authorizeWithCsrf(post("/api/boards"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(boardCount()).isZero();
    }

    @Test
    void createBoardRejectsAMissingName() throws Exception {
        mockMvc.perform(owner.authorizeWithCsrf(post("/api/boards"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        assertThat(boardCount()).isZero();
    }

    @Test
    void createBoardRejectsANameLongerThanSixtyCharacters() throws Exception {
        String name = "a".repeat(61);

        mockMvc.perform(owner.authorizeWithCsrf(post("/api/boards"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").value("name must be between 1 and 60 characters"));

        assertThat(boardCount()).isZero();
    }

    @Test
    void createBoardAcceptsANameOfExactlySixtyCharacters() throws Exception {
        String name = "a".repeat(60);

        mockMvc.perform(owner.authorizeWithCsrf(post("/api/boards"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value(name));
    }

    @Test
    void listBoardsReturnsSummariesWithoutColumns() throws Exception {
        createBoard("First");
        createBoard("Second");

        mockMvc.perform(owner.authorize(get("/api/boards")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").isNumber())
                .andExpect(jsonPath("$[0].name").value("First"))
                .andExpect(jsonPath("$[0].sortMode").value("custom"))
                .andExpect(jsonPath("$[0].role").value("owner"))
                .andExpect(jsonPath("$[0].owner.id").value(owner.userId()))
                .andExpect(jsonPath("$[0].owner.username").value("owner"))
                .andExpect(jsonPath("$[0].columns").doesNotExist())
                .andExpect(jsonPath("$[1].name").value("Second"))
                .andExpect(jsonPath("$[1].role").value("owner"))
                .andExpect(jsonPath("$[1].owner.id").value(owner.userId()));
    }

    @Test
    void getBoardReturnsTheFullBoardWithColumnsInCreationOrder() throws Exception {
        long boardId = createBoard("Sprint");

        mockMvc.perform(owner.authorize(get("/api/boards/{id}", boardId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(boardId))
                .andExpect(jsonPath("$.name").value("Sprint"))
                .andExpect(jsonPath("$.sortMode").value("custom"))
                .andExpect(jsonPath("$.role").value("owner"))
                .andExpect(jsonPath("$.owner.id").value(owner.userId()))
                .andExpect(jsonPath("$.owner.username").value("owner"))
                .andExpect(jsonPath("$.columns.length()").value(3))
                .andExpect(jsonPath("$.columns[0].name").value("To Do"))
                .andExpect(jsonPath("$.columns[0].cards").isEmpty())
                .andExpect(jsonPath("$.columns[1].name").value("In Progress"))
                .andExpect(jsonPath("$.columns[1].cards").isEmpty())
                .andExpect(jsonPath("$.columns[2].name").value("Done"))
                .andExpect(jsonPath("$.columns[2].cards").isEmpty());
    }

    @Test
    void unknownBoardReturns404NotFoundInTheStandardShape() throws Exception {
        mockMvc.perform(owner.authorize(get("/api/boards/{id}", 999_999)))
                .andExpect(status().isNotFound())
                .andExpect(content().json("""
                        {"status":404,"code":"NOT_FOUND","message":"Board 999999 not found"}""",
                        JsonCompareMode.STRICT));
    }

    @Test
    void aFailureWhileCreatingTheThirdColumnLeavesNoBoardBehind() {
        jdbc.execute("""
                CREATE TRIGGER fail_on_done BEFORE INSERT ON board_columns
                FOR EACH ROW CALL 'com.example.kanban.board.FailOnDoneTrigger'
                """);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(owner.userId(), null, List.of()));
        try {
            assertThatThrownBy(() -> boardService.create("Atomic board"))
                    .isInstanceOf(JpaSystemException.class)
                    .hasMessageContaining("forced failure while creating the third column");
        }
        finally {
            SecurityContextHolder.clearContext();
            jdbc.execute("DROP TRIGGER fail_on_done");
        }

        assertThat(boardCount()).isZero();
        assertThat(jdbc.queryForObject("select count(*) from board_columns", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from board_members", Integer.class)).isZero();
    }

    private long createBoard(String name) throws Exception {
        String body = mockMvc.perform(owner.authorizeWithCsrf(post("/api/boards"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\"}"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(body).get("id").asLong();
    }

    private int boardCount() {
        return jdbc.queryForObject("select count(*) from boards", Integer.class);
    }
}
