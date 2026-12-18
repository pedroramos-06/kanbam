package com.example.kanban.sharing;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class BoardMemberIdTest {

    @Test
    void comparesByBoardAndUser() {
        BoardMemberId id = new BoardMemberId(1L, 2L);

        assertThat(id.getBoard()).isEqualTo(1L);
        assertThat(id.getUser()).isEqualTo(2L);
        assertThat(id).isEqualTo(id);
        assertThat(id).isEqualTo(new BoardMemberId(1L, 2L));
        assertThat(id.hashCode()).isEqualTo(new BoardMemberId(1L, 2L).hashCode());
        assertThat(id).isNotEqualTo(new BoardMemberId(1L, 3L));
        assertThat(id).isNotEqualTo(new BoardMemberId(3L, 2L));
        assertThat(id).isNotEqualTo(null);
        assertThat(id).isNotEqualTo("not a board member id");
    }
}
