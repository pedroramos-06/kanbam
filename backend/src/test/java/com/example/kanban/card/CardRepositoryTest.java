package com.example.kanban.card;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.example.kanban.board.Board;
import com.example.kanban.board.BoardRepository;
import com.example.kanban.column.BoardColumn;
import com.example.kanban.user.User;
import com.example.kanban.user.UserRepository;
import jakarta.persistence.EntityManager;
import java.lang.reflect.Method;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class CardRepositoryTest {

    @Autowired
    private CardRepository cards;

    @Autowired
    private BoardRepository boards;

    @Autowired
    private UserRepository users;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EntityManager entityManager;

    @Test
    void persistsACardWithEveryField() {
        BoardColumn column = savedColumn();
        Card card = new Card(
                column,
                "Write the spec",
                "A long description",
                LocalDate.of(2026, 12, 20),
                Priority.high,
                0);

        cards.saveAndFlush(card);
        entityManager.clear();

        Card reloaded = cards.findById(card.getId()).orElseThrow();

        assertThat(reloaded.getColumn().getId()).isEqualTo(column.getId());
        assertThat(reloaded.getTitle()).isEqualTo("Write the spec");
        assertThat(reloaded.getDescription()).isEqualTo("A long description");
        assertThat(reloaded.getDueDate()).isEqualTo(LocalDate.of(2026, 12, 20));
        assertThat(reloaded.getPriority()).isEqualTo(Priority.high);
        assertThat(reloaded.getPosition()).isZero();
    }

    @Test
    void deletingTheColumnRowCascadesToItsCards() {
        BoardColumn column = savedColumn();
        Card card = new Card(column, "Card", null, null, Priority.medium, 0);
        cards.saveAndFlush(card);
        Long columnId = column.getId();
        entityManager.clear();

        jdbc.update("delete from board_columns where id = ?", columnId);

        assertThat(cardCount(columnId)).isZero();
    }

    @Test
    void exposesNoPublicSetterForColumnOrPosition() {
        assertThat(Card.class.getMethods())
                .extracting(Method::getName)
                .doesNotContain("setColumn", "setColumnId", "setPosition");
    }

    @Test
    void priorityHasTheFourSpecValues() {
        assertThat(Priority.values())
                .containsExactly(Priority.low, Priority.medium, Priority.high, Priority.urgent);
    }

    @Test
    void theDatabaseRejectsAnUnknownPriority() {
        Long columnId = savedColumn().getId();

        assertThatThrownBy(() -> insertCardDirectly(columnId, "blocker", 0))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void theSchemaAllowsTwoCardsAtTheSamePosition() {
        Long columnId = savedColumn().getId();

        insertCardDirectly(columnId, "low", 0);
        insertCardDirectly(columnId, "low", 0);

        assertThat(cardCount(columnId)).isEqualTo(2);
    }

    private BoardColumn savedColumn() {
        User owner = users.saveAndFlush(new User("crt_owner", "Owner", "$2a$10$hash"));
        Board board = new Board("Sprint board", owner);
        BoardColumn column = board.addColumn("To Do", 10);
        boards.saveAndFlush(board);
        return column;
    }

    private int cardCount(Long columnId) {
        return jdbc.queryForObject(
                "select count(*) from cards where column_id = ?", Integer.class, columnId);
    }

    private void insertCardDirectly(Long columnId, String priority, int position) {
        jdbc.update(
                "insert into cards (column_id, title, priority, position) values (?, ?, ?, ?)",
                columnId,
                "Raw card",
                priority,
                position);
    }
}
