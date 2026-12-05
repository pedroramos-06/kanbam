package com.example.kanban.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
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
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import jakarta.persistence.Entity;
import jakarta.persistence.LockModeType;
import java.util.HashSet;
import java.util.Set;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.repository.Repository;
import org.springframework.web.bind.annotation.RestController;

/**
 * Enforces the architectural rule the WIP guarantee rests on: only the
 * {@code placement} package changes a card's column or position, or a column's
 * {@code wipLimit}. Test classes are not analyzed, so tests may still build
 * entities and call repositories directly.
 *
 * <p>A method changes a protected field when it writes it directly or through a
 * helper declared on the same entity, so a delegating mutator cannot hide the
 * write. Only self-calls are ignored (an entity may reuse its own helper); a
 * call from one entity to another is still checked, so {@code Card} cannot
 * change a {@code BoardColumn}'s limit from outside {@code placement}. An
 * unresolvable call target counts as a violation instead of being treated as
 * safe, except for calls on an array type: the {@code clone()} inside an
 * enum's generated {@code values()} is a compiler-generated JDK call, not an
 * entity mutation.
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

    private static final Set<String> CARD_PROTECTED_FIELDS = Set.of("column", "position");

    private static final Set<String> COLUMN_PROTECTED_FIELDS = Set.of("wipLimit");

    private ArchitectureTest() {
    }

    /**
     * A call that changes one of the fields the WIP rule protects. Exposed to
     * {@code ArchitectureRuleFixtureTest}, which proves the transitive check on
     * fixture classes with the same predicate factory the rules use.
     */
    static DescribedPredicate<JavaMethodCall> changesProtectedFieldsOf(
            Class<?> cardEntity,
            Set<String> cardFields,
            Class<?> columnEntity,
            Set<String> columnFields) {
        return new DescribedPredicate<>("change a card's column or position, or a column's wipLimit") {
            @Override
            public boolean test(JavaMethodCall call) {
                return changesProtectedFields(call, cardEntity, cardFields)
                        || changesProtectedFields(call, columnEntity, columnFields);
            }
        };
    }

    private static boolean changesProtectedFields(
            JavaMethodCall call, Class<?> entity, Set<String> protectedFields) {
        if (call.getTarget().getOwner().isArray()) {
            return false;
        }
        if (sameClass(call.getOriginOwner(), call.getTarget().getOwner())) {
            return false;
        }
        JavaMethod target = resolvedMethod(call);
        if (target == null) {
            return true;
        }
        return target.getOwner().isEquivalentTo(entity)
                && writesProtectedFields(target, protectedFields, new HashSet<>());
    }

    private static JavaMethod resolvedMethod(JavaMethodCall call) {
        return call.getTarget().resolveMember()
                .filter(JavaMethod.class::isInstance)
                .map(JavaMethod.class::cast)
                .orElse(null);
    }

    private static boolean sameClass(JavaClass left, JavaClass right) {
        return left.getFullName().equals(right.getFullName());
    }

    private static boolean writesProtectedFields(
            JavaMethod method, Set<String> protectedFields, Set<JavaMethod> visited) {
        if (!visited.add(method)) {
            return false;
        }
        boolean directWrite = method.getFieldAccesses().stream()
                .anyMatch(access -> access.getAccessType() == JavaFieldAccess.AccessType.SET
                        && protectedFields.contains(access.getTarget().getName()));
        if (directWrite) {
            return true;
        }
        return method.getCallsFromSelf().stream()
                .filter(JavaMethodCall.class::isInstance)
                .map(JavaMethodCall.class::cast)
                .filter(call -> sameClass(call.getTarget().getOwner(), method.getOwner()))
                .anyMatch(call -> {
                    JavaMethod helper = resolvedMethod(call);
                    return helper == null || writesProtectedFields(helper, protectedFields, visited);
                });
    }

    private static final DescribedPredicate<JavaClass> REPOSITORY_OR_ENTITY =
            new DescribedPredicate<>("a repository or an entity") {
                @Override
                public boolean test(JavaClass type) {
                    return type.isAssignableTo(Repository.class) || type.isAnnotatedWith(Entity.class);
                }
            };

    private static final DescribedPredicate<JavaMethodCall> COLUMN_LOCK_LOOKUP =
            new DescribedPredicate<>("take a column row lock") {
                @Override
                public boolean test(JavaMethodCall call) {
                    if (call.getTarget().getOwner().isArray()) {
                        return false;
                    }
                    JavaMethod target = resolvedMethod(call);
                    if (target == null) {
                        return true;
                    }
                    return target.getOwner().isAssignableTo(ColumnRepository.class)
                            && isPessimisticWriteLock(target);
                }
            };

    private static final DescribedPredicate<JavaConstructorCall> CARD_CONSTRUCTOR =
            new DescribedPredicate<>("construct a Card") {
                @Override
                public boolean test(JavaConstructorCall call) {
                    return call.getTarget().getOwner().isEquivalentTo(Card.class);
                }
            };

    @ArchTest
    static final ArchRule card_placement_and_column_limit_change_only_in_placement =
            noClasses()
                    .that().resideOutsideOfPackage(PLACEMENT)
                    .should().callMethodWhere(changesProtectedFieldsOf(
                            Card.class, CARD_PROTECTED_FIELDS,
                            BoardColumn.class, COLUMN_PROTECTED_FIELDS))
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
    static final ArchRule column_repository_declares_a_pessimistic_write_lock =
            classes()
                    .that().haveFullyQualifiedName(ColumnRepository.class.getName())
                    .should(declareAPessimisticWriteLock())
                    .because("the lock rule matches @Lock(PESSIMISTIC_WRITE); without such a method it would pass vacuously");

    @ArchTest
    static final ArchRule cards_are_constructed_only_in_placement =
            noClasses()
                    .that().resideOutsideOfPackage(PLACEMENT)
                    .should().callConstructorWhere(CARD_CONSTRUCTOR)
                    .because("the constructor sets column and position, which only placement may decide");

    private static boolean isPessimisticWriteLock(JavaMethod method) {
        return method.tryGetAnnotationOfType(Lock.class)
                .map(lock -> lock.value() == LockModeType.PESSIMISTIC_WRITE)
                .orElse(false);
    }

    private static ArchCondition<JavaClass> declareAPessimisticWriteLock() {
        return new ArchCondition<>("declare a method annotated with @Lock(PESSIMISTIC_WRITE)") {
            @Override
            public void check(JavaClass type, ConditionEvents events) {
                boolean found = type.getMethods().stream().anyMatch(ArchitectureTest::isPessimisticWriteLock);
                if (!found) {
                    events.add(SimpleConditionEvent.violated(
                            type, type.getName() + " declares no @Lock(PESSIMISTIC_WRITE) method"));
                }
            }
        };
    }
}
