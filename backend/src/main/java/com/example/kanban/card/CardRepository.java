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
     * Takes the card row lock. Moves of the same card must serialize here so a
     * transaction cannot act on a stale {@code column} read before the lock.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Card c where c.id = :id")
    Optional<Card> findByIdForUpdate(@Param("id") Long id);
}
