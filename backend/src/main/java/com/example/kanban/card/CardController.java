package com.example.kanban.card;

import com.example.kanban.board.BoardDtos.BoardResponse;
import com.example.kanban.card.CardDtos.CardResponse;
import com.example.kanban.card.CardDtos.CreateCardRequest;
import com.example.kanban.card.CardDtos.MoveCardRequest;
import com.example.kanban.card.CardDtos.UpdateCardRequest;
import com.example.kanban.placement.PlacementService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class CardController {

    private final PlacementService placement;

    public CardController(PlacementService placement) {
        this.placement = placement;
    }

    @PostMapping("/columns/{columnId}/cards")
    @ResponseStatus(HttpStatus.CREATED)
    public CardResponse create(
            @PathVariable Long columnId,
            @Valid @RequestBody CreateCardRequest request) {
        return placement.createCard(columnId, request);
    }

    @PostMapping("/cards/{id}/move")
    public BoardResponse move(
            @PathVariable Long id,
            @Valid @RequestBody MoveCardRequest request) {
        return placement.moveCard(id, request);
    }

    @PatchMapping("/cards/{id}")
    public CardResponse update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateCardRequest request) {
        return placement.updateCard(id, request);
    }

    @DeleteMapping("/cards/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        placement.deleteCard(id);
    }
}
