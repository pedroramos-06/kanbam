package com.example.kanban.card;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CardRepository extends JpaRepository<Card, Long> {

    long countByColumnId(Long columnId);

    List<Card> findByColumnIdOrderByPosition(Long columnId);
}
