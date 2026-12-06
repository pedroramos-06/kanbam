package com.example.kanban.card;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CardRepository extends JpaRepository<Card, Long> {

    long countByColumnId(Long columnId);

    List<Card> findByColumnIdOrderByPosition(Long columnId);

    /**
     * Reads the card's board without loading the entity, so the move can lock
     * the board's columns before the card row is read.
     */
    @Query("select c.column.board.id from Card c where c.id = :id")
    Optional<Long> findBoardIdByCardId(@Param("id") Long id);

    /**
     * Takes the card row lock and reads the current row. Called only after the
     * board's column rows are locked, so a card lock is never held while
     * waiting for a column lock.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Card c where c.id = :id")
    Optional<Card> findByIdForUpdate(@Param("id") Long id);
}
