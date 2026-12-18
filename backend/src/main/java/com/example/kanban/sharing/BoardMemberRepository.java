package com.example.kanban.sharing;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * Board membership lookups. Deliberately extends {@link Repository} rather
 * than {@code JpaRepository}: the only delete offered removes a {@code member}
 * row, so an owner row cannot be deleted through repository misuse. Board
 * deletion removes rows through the foreign key cascade.
 */
public interface BoardMemberRepository extends Repository<BoardMember, BoardMemberId> {

    <S extends BoardMember> S save(S member);

    Optional<BoardMember> findByBoardIdAndUserId(Long boardId, Long userId);

    @Query("""
            select m.role from BoardMember m
            where m.board.id = :boardId and m.user.id = :userId
            """)
    Optional<BoardRole> findRole(@Param("boardId") Long boardId, @Param("userId") Long userId);

    @Query("""
            select m from BoardMember m
            join fetch m.user
            where m.board.id = :boardId
            order by case when m.role = com.example.kanban.sharing.BoardRole.owner then 0 else 1 end,
                     m.user.displayName asc,
                     m.user.id asc
            """)
    List<BoardMember> findByBoardIdOrdered(@Param("boardId") Long boardId);

    @Query("""
            select m from BoardMember m
            join fetch m.board b
            join fetch b.owner
            where m.user.id = :userId
            order by b.id asc
            """)
    List<BoardMember> findByUserIdOrdered(@Param("userId") Long userId);

    @Modifying
    @Query("""
            delete from BoardMember m
            where m.board.id = :boardId
              and m.user.id = :userId
              and m.role = com.example.kanban.sharing.BoardRole.member
            """)
    int deleteMember(@Param("boardId") Long boardId, @Param("userId") Long userId);
}
