package com.example.kanban.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import jakarta.persistence.EntityManager;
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
class UserRepositoryTest {

    @Autowired
    private UserRepository users;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EntityManager entityManager;

    @Test
    void persistsAUserWithNoAvatarByDefault() {
        User user = new User("alice", "Alice Example", "$2a$10$hash");

        users.saveAndFlush(user);
        entityManager.clear();

        User reloaded = users.findById(user.getId()).orElseThrow();
        assertThat(reloaded.getId()).isNotNull();
        assertThat(reloaded.getUsername()).isEqualTo("alice");
        assertThat(reloaded.getDisplayName()).isEqualTo("Alice Example");
        assertThat(reloaded.getPasswordHash()).isEqualTo("$2a$10$hash");
        assertThat(reloaded.getAvatarKey()).isNull();
    }

    @Test
    void findsAUserByUsername() {
        users.saveAndFlush(new User("alice", "Alice Example", "$2a$10$hash"));
        entityManager.clear();

        assertThat(users.findByUsername("alice"))
                .get()
                .extracting(User::getDisplayName)
                .isEqualTo("Alice Example");
    }

    @Test
    void reportsWhetherAUsernameExists() {
        users.saveAndFlush(new User("alice", "Alice Example", "$2a$10$hash"));

        assertThat(users.existsByUsername("alice")).isTrue();
        assertThat(users.existsByUsername("bob")).isFalse();
    }

    @Test
    void editsDisplayNameAndAvatarKey() {
        User user = new User("alice", "Alice Example", "$2a$10$hash");
        users.saveAndFlush(user);

        user.changeDisplayName("Alice Renamed");
        user.changeAvatarKey("generated-avatar.png");
        users.saveAndFlush(user);
        entityManager.clear();

        User reloaded = users.findById(user.getId()).orElseThrow();
        assertThat(reloaded.getDisplayName()).isEqualTo("Alice Renamed");
        assertThat(reloaded.getAvatarKey()).isEqualTo("generated-avatar.png");
    }

    @Test
    void rejectsADuplicateUsername() {
        users.saveAndFlush(new User("alice", "Alice Example", "$2a$10$hash"));

        assertThatThrownBy(() -> users.saveAndFlush(new User("alice", "Another Alice", "$2a$10$hash")))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void theDatabaseRejectsAnUppercaseUsername() {
        assertThatThrownBy(() -> insertUserDirectly("Alice", "Alice Example", "$2a$10$hash"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void theDatabaseRequiresADisplayName() {
        assertThatThrownBy(() -> insertUserDirectly("alice", null, "$2a$10$hash"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void theDatabaseRequiresAPasswordHash() {
        assertThatThrownBy(() -> insertUserDirectly("alice", "Alice Example", null))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private void insertUserDirectly(String username, String displayName, String passwordHash) {
        jdbc.update(
                "insert into users (username, display_name, password_hash) values (?, ?, ?)",
                username,
                displayName,
                passwordHash);
    }
}
