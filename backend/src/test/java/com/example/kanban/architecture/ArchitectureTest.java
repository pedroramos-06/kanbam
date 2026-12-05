package com.example.kanban.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.example.kanban.card.Card;
import com.example.kanban.column.BoardColumn;
import com.example.kanban.column.ColumnRepository;
import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaConstructorCall;
import com.tngtech.archunit.core.domain.JavaFieldAccess;
import com.tngtech.archunit.core.domain.JavaMethod;
import com.tngtech.archunit.core.domain.JavaMethodCall;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import jakarta.persistence.Entity;
import java.util.Set;
import org.springframework.data.repository.Repository;
import org.springframework.web.bind.annotation.RestController;

/**
 * Enforces the architectural rule the WIP guarantee rests on: only the
 * {@code placement} package changes a card's column or position, or a column's
 * {@code wipLimit}. Test classes are not analyzed, so tests may still build
 * entities and call repositories directly.
 *
 * <p>Each rule was shown to fail with a temporary violating call before it was
 * committed (Task 10). There is deliberately no {@code FreezingArchRule} and no
 * violation store: a violation fails the build.
 */
@AnalyzeClasses(
        packages = "com.example.kanban",
        importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

    private static final String PLACEMENT = "..placement..";

    private ArchitectureTest() {
    }

    /** A method that writes one of the fields the WIP rule protects. */
    private static final DescribedPredicate<JavaMethodCall> CHANGES_CARD_PLACEMENT_OR_COLUMN_LIMIT =
            new DescribedPredicate<>("change a card's column or position, or a column's wipLimit") {
                @Override
                public boolean test(JavaMethodCall call) {
                    JavaMethod method = call.getTarget().resolveMember().orElse(null);
                    if (method == null) {
                        return false;
                    }
                    JavaClass owner = method.getOwner();
                    if (owner.isEquivalentTo(Card.class)) {
                        return writesAnyOf(method, Set.of("column", "position"));
                    }
                    if (owner.isEquivalentTo(BoardColumn.class)) {
                        return writesAnyOf(method, Set.of("wipLimit"));
                    }
                    return false;
                }
            };

    private static final DescribedPredicate<JavaClass> REPOSITORY_OR_ENTITY =
            new DescribedPredicate<>("a repository or an entity") {
                @Override
                public boolean test(JavaClass type) {
                    return type.isAssignableTo(Repository.class) || type.isAnnotatedWith(Entity.class);
                }
            };

    private static final DescribedPredicate<JavaMethodCall> COLUMN_LOCK_LOOKUP =
            new DescribedPredicate<>("take the column row lock") {
                @Override
                public boolean test(JavaMethodCall call) {
                    return call.getTarget().getName().equals("findByIdForUpdate")
                            && call.getTarget().getOwner().isAssignableTo(ColumnRepository.class);
                }
            };

    private static final DescribedPredicate<JavaConstructorCall> CARD_CONSTRUCTOR =
            new DescribedPredicate<>("construct a Card") {
                @Override
                public boolean test(JavaConstructorCall call) {
                    return call.getTarget().getOwner().isEquivalentTo(Card.class);
                }
            };

    // The two entities are excluded as callers so one may reuse its own mutator;
    // building a Card is covered by the constructor rule below.
    @ArchTest
    static final ArchRule card_placement_and_column_limit_change_only_in_placement =
            noClasses()
                    .that().resideOutsideOfPackage(PLACEMENT)
                    .and().areNotAssignableTo(Card.class)
                    .and().areNotAssignableTo(BoardColumn.class)
                    .should().callMethodWhere(CHANGES_CARD_PLACEMENT_OR_COLUMN_LIMIT)
                    .because("column, position and wipLimit may only change through placement/");

    @ArchTest
    static final ArchRule controllers_do_not_depend_on_repositories_or_entities =
            noClasses()
                    .that().areAnnotatedWith(RestController.class)
                    .should().dependOnClassesThat(REPOSITORY_OR_ENTITY)
                    .because("controllers delegate to services and hold no persistence or business rules");

    @ArchTest
    static final ArchRule column_lock_is_taken_only_in_placement =
            noClasses()
                    .that().resideOutsideOfPackage(PLACEMENT)
                    .should().callMethodWhere(COLUMN_LOCK_LOOKUP)
                    .because("the lock is only effective inside a placement transaction");

    @ArchTest
    static final ArchRule cards_are_constructed_only_in_placement =
            noClasses()
                    .that().resideOutsideOfPackage(PLACEMENT)
                    .should().callConstructorWhere(CARD_CONSTRUCTOR)
                    .because("the constructor sets column and position, which only placement may decide");

    private static boolean writesAnyOf(JavaMethod method, Set<String> fieldNames) {
        return method.getFieldAccesses().stream()
                .anyMatch(access -> access.getAccessType() == JavaFieldAccess.AccessType.SET
                        && fieldNames.contains(access.getTarget().getName()));
    }
}
