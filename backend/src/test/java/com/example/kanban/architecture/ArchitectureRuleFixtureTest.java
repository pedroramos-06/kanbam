package com.example.kanban.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.example.kanban.architecture.fixtures.CrossEntityViolationFixture;
import com.example.kanban.architecture.fixtures.DelegatingCardFixture;
import com.example.kanban.architecture.fixtures.DelegatingColumnFixture;
import com.example.kanban.architecture.fixtures.DelegatingViolationFixture;
import com.example.kanban.architecture.fixtures.EditableFieldViolationFixture;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.lang.ArchRule;
import java.util.Set;
import org.junit.jupiter.api.Test;

/**
 * Proves the transitive protected-field check on fixture classes imported with
 * {@link ClassFileImporter}, which bypasses the test-class exclusion of the
 * {@code @AnalyzeClasses} rules. This keeps the one-time manual mutation proof
 * from Task 10 repeatable in the normal suite.
 */
class ArchitectureRuleFixtureTest {

    private static final Set<String> CARD_FIELDS = Set.of("column", "position");

    private static final Set<String> COLUMN_FIELDS = Set.of("wipLimit");

    private static final JavaClasses FIXTURES = new ClassFileImporter().importClasses(
            DelegatingCardFixture.class,
            DelegatingColumnFixture.class,
            DelegatingViolationFixture.class,
            EditableFieldViolationFixture.class,
            CrossEntityViolationFixture.class);

    @Test
    void rejectsAFieldWriteHiddenBehindADelegatingMutator() {
        assertThatThrownBy(() -> ruleFor(DelegatingViolationFixture.class).check(FIXTURES))
                .isInstanceOf(AssertionError.class)
                .hasMessageContaining("DelegatingViolationFixture");
    }

    @Test
    void allowsWritesToEditableFieldsOnly() {
        assertThatCode(() -> ruleFor(EditableFieldViolationFixture.class).check(FIXTURES))
                .doesNotThrowAnyException();
    }

    @Test
    void rejectsAWriteToAnotherEntitysProtectedField() {
        assertThatThrownBy(() -> ruleFor(CrossEntityViolationFixture.class).check(FIXTURES))
                .isInstanceOf(AssertionError.class)
                .hasMessageContaining("CrossEntityViolationFixture");
    }

    @Test
    void ignoresSelfCallsSoAnEntityMayReuseItsOwnHelper() {
        assertThatCode(() -> ruleFor(DelegatingCardFixture.class).check(FIXTURES))
                .doesNotThrowAnyException();
    }

    private static ArchRule ruleFor(Class<?> caller) {
        return noClasses()
                .that().areAssignableTo(caller)
                .should().callMethodWhere(ArchitectureTest.changesProtectedFieldsOf(
                        DelegatingCardFixture.class, CARD_FIELDS,
                        DelegatingColumnFixture.class, COLUMN_FIELDS));
    }
}
