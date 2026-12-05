package com.example.kanban.column;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Column lookups. Any operation that can change a column's card count or limit
 * must first take the row lock through {@link #findByIdForUpdate(Long)}.
 */
public interface ColumnRepository extends JpaRepository<BoardColumn, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from BoardColumn c where c.id = :id")
    Optional<BoardColumn> findByIdForUpdate(@Param("id") Long id);
}
