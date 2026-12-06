package com.example.kanban.column;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Column lookups. Any operation that can change a column's card count or limit
 * must first take the row lock: {@link #findByIdForUpdate(Long)} for one
 * column, or {@link #findByBoardIdForUpdate(Long)} when a move must hold the
 * whole board.
 */
public interface ColumnRepository extends JpaRepository<BoardColumn, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from BoardColumn c where c.id = :id")
    Optional<BoardColumn> findByIdForUpdate(@Param("id") Long id);

    /**
     * Locks every column of one board in ascending id order. A move locks these
     * before the card row: the column holder re-indexes cards, so taking the
     * card row first would let two moves deadlock on each other's card.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from BoardColumn c where c.board.id = :boardId order by c.id")
    List<BoardColumn> findByBoardIdForUpdate(@Param("boardId") Long boardId);
}
