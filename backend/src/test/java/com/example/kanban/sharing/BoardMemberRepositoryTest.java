package com.example.kanban.sharing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import com.example.kanban.board.Board;
import com.example.kanban.board.BoardRepository;
import com.example.kanban.user.User;
import com.example.kanban.user.UserRepository;
import jakarta.persistence.EntityManager;
import java.lang.reflect.Method;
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
class BoardMemberRepositoryTest {

    @Autowired
    private BoardMemberRepository members;

    @Autowired
    private BoardRepository boards;

    @Autowired
    private UserRepository users;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EntityManager entityManager;

    @Test
    void persistsAnOwnerMembershipAndFindsItByBoardAndUser() {
        User owner = savedUser("bmr_zoe", "Zoe Owner");
        Board board = savedBoard(owner);
        members.save(new BoardMember(board, owner, BoardRole.owner));
        entityManager.flush();
        entityManager.clear();

        BoardMember reloaded = members.findByBoardIdAndUserId(board.getId(), owner.getId()).orElseThrow();

        assertThat(reloaded.getBoard().getId()).isEqualTo(board.getId());
        assertThat(reloaded.getUser().getId()).isEqualTo(owner.getId());
        assertThat(reloaded.getRole()).isEqualTo(BoardRole.owner);
    }

    @Test
    void persistsTheBoardOwnerRelation() {
        User owner = savedUser("bmr_zoe", "Zoe Owner");
        Board board = savedBoard(owner);
        entityManager.clear();

        Board reloaded = boards.findById(board.getId()).orElseThrow();

        assertThat(reloaded.getOwner().getId()).isEqualTo(owner.getId());
        assertThat(reloaded.getOwner().getUsername()).isEqualTo("bmr_zoe");
    }

    @Test
    void listsMembersWithOwnerFirstThenByDisplayNameAndId() {
        User owner = savedUser("bmr_zoe", "Zoe Owner");
        User aliceFirst = savedUser("bmr_alice1", "Alice");
        User aliceSecond = savedUser("bmr_alice2", "Alice");
        User bob = savedUser("bmr_bob", "Bob");
        Board board = savedBoard(owner);

        // Inserted out of order so the query, not insertion order, decides the result.
        members.save(new BoardMember(board, bob, BoardRole.member));
        members.save(new BoardMember(board, aliceSecond, BoardRole.member));
        members.save(new BoardMember(board, owner, BoardRole.owner));
        members.save(new BoardMember(board, aliceFirst, BoardRole.member));
        entityManager.flush();
        entityManager.clear();

        assertThat(members.findByBoardIdOrdered(board.getId()))
                .extracting(member -> member.getUser().getUsername(), BoardMember::getRole)
                .containsExactly(
                        tuple("bmr_zoe", BoardRole.owner),
                        tuple("bmr_alice1", BoardRole.member),
                        tuple("bmr_alice2", BoardRole.member),
                        tuple("bmr_bob", BoardRole.member));
    }

    @Test
    void deletingTheBoardCascadesToItsMemberships() {
        User owner = savedUser("bmr_zoe", "Zoe Owner");
        User member = savedUser("bmr_alice", "Alice");
        Board board = savedBoard(owner);
        members.save(new BoardMember(board, owner, BoardRole.owner));
        members.save(new BoardMember(board, member, BoardRole.member));
        entityManager.flush();
        Long boardId = board.getId();
        entityManager.clear();

        boards.delete(boards.findById(boardId).orElseThrow());
        boards.flush();

        assertThat(membershipCount(boardId)).isZero();
    }

    @Test
    void deletingTheBoardRowCascadesToItsMemberships() {
        User owner = savedUser("bmr_zoe", "Zoe Owner");
        Board board = savedBoard(owner);
        members.save(new BoardMember(board, owner, BoardRole.owner));
        entityManager.flush();
        Long boardId = board.getId();

        jdbc.update("delete from boards where id = ?", boardId);

        assertThat(membershipCount(boardId)).isZero();
    }

    @Test
    void theRepositoryCannotRemoveTheOwnerMembership() {
        User owner = savedUser("bmr_zoe", "Zoe Owner");
        Board board = savedBoard(owner);
        members.save(new BoardMember(board, owner, BoardRole.owner));
        entityManager.flush();

        int removed = members.deleteMember(board.getId(), owner.getId());

        assertThat(removed).isZero();
        assertThat(membershipCount(board.getId())).isEqualTo(1);
    }

    @Test
    void removesAMemberMembership() {
        User owner = savedUser("bmr_zoe", "Zoe Owner");
        User member = savedUser("bmr_alice", "Alice");
        Board board = savedBoard(owner);
        members.save(new BoardMember(board, owner, BoardRole.owner));
        members.save(new BoardMember(board, member, BoardRole.member));
        entityManager.flush();

        int removed = members.deleteMember(board.getId(), member.getId());

        assertThat(removed).isEqualTo(1);
        assertThat(members.findByBoardIdAndUserId(board.getId(), member.getId())).isEmpty();
        assertThat(members.findByBoardIdAndUserId(board.getId(), owner.getId())).isPresent();
    }

    @Test
    void theDatabaseRejectsAnUnknownRole() {
        User owner = savedUser("bmr_zoe", "Zoe Owner");
        Board board = savedBoard(owner);

        assertThatThrownBy(() -> jdbc.update(
                        "insert into board_members (board_id, user_id, role) values (?, ?, ?)",
                        board.getId(),
                        owner.getId(),
                        "admin"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void theDatabaseRejectsADuplicateMembership() {
        User owner = savedUser("bmr_zoe", "Zoe Owner");
        Board board = savedBoard(owner);
        members.save(new BoardMember(board, owner, BoardRole.owner));
        entityManager.flush();

        assertThatThrownBy(() -> jdbc.update(
                        "insert into board_members (board_id, user_id, role) values (?, ?, ?)",
                        board.getId(),
                        owner.getId(),
                        "member"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void theDatabaseRequiresAnOwnerForEveryBoard() {
        assertThatThrownBy(() -> jdbc.update("insert into boards (name) values (?)", "Raw board"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void theDatabaseRequiresTheOwnerToBeARegisteredUser() {
        assertThatThrownBy(() -> jdbc.update(
                        "insert into boards (name, owner_id) values (?, ?)", "Raw board", 999_999L))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void deletingAMemberUserCascadesToTheirMemberships() {
        User owner = savedUser("bmr_zoe", "Zoe Owner");
        User member = savedUser("bmr_alice", "Alice");
        Board board = savedBoard(owner);
        members.save(new BoardMember(board, owner, BoardRole.owner));
        members.save(new BoardMember(board, member, BoardRole.member));
        entityManager.flush();

        jdbc.update("delete from users where id = ?", member.getId());

        assertThat(members.findByBoardIdAndUserId(board.getId(), member.getId())).isEmpty();
        assertThat(members.findByBoardIdAndUserId(board.getId(), owner.getId())).isPresent();
    }

    @Test
    void exposesNoPublicSetterForOwner() {
        assertThat(Board.class.getMethods())
                .extracting(Method::getName)
                .doesNotContain("setOwner", "setOwnerId");
    }

    private User savedUser(String username, String displayName) {
        return users.saveAndFlush(new User(username, displayName, "$2a$10$hash"));
    }

    private Board savedBoard(User owner) {
        return boards.saveAndFlush(new Board("Shared board", owner));
    }

    private int membershipCount(Long boardId) {
        return jdbc.queryForObject(
                "select count(*) from board_members where board_id = ?", Integer.class, boardId);
    }
}
