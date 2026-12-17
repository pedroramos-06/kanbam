---------------- MODULE PlacementConcurrency ----------------
(*
  Formal model of the placement/ concurrency protocol in this repository.

  The model mirrors the lock order and the writes in
  backend/src/main/java/com/example/kanban/placement/PlacementService.java:

    createCard    -> lock one column, count, refuse at limit, append at bottom
    moveCard      -> read boardId (no lock), lock every column of that board in
                     ascending id order, lock the card row, then:
                       * refuse a target column on another board
                       * same column: custom-mode reorder, no WIP check
                       * different column: refuse at target limit, insert at
                         targetIndex or at the bottom, re-index both columns
    deleteCard    -> read boardId (no lock), lock every column of that board in
                     ascending id order, lock the card row, delete, re-index
    updateColumn  -> lock one column, count, refuse newLimit < count, write limit

  One board has columns 1 and 2; a second board has column 3. Cards are a
  bounded pool of slots: an absent slot is a card that does not exist yet.
  Each process runs at most one transaction per model run (two concurrent
  placement transactions in total), then stops; this is the bound that keeps
  the check cheap. Sort mode is fixed at custom, which is the mode where
  cross-column insertion indices and same-column reorders both run. The model
  covers placement invariants and lock ordering; it does not model HTTP
  validation, sorting views, updateCard, createColumn, deleteColumn or
  deleteBoard.

  Each transition is one indivisible step in PlacementService or in the
  repository method it calls. Lock acquisition is separate from the write so
  that waiting for a row lock is visible to TLC.
*)
EXTENDS Naturals, FiniteSets, Sequences, TLC

CONSTANTS Procs, Columns, Cards

BoardOf(c) == IF c <= 2 THEN 1 ELSE 2
BoardOneColumns == {c \in Columns : BoardOf(c) = 1}
BoardCols(b) == IF b = 1 THEN <<1, 2>> ELSE <<3>>

VARIABLES
    pc,          \* process state: 0 idle, 10/11 create, 20/21/22 move/delete, 40/41 update, 99 done
    req,         \* current request per process
    colLock,     \* column row lock owner (0 = free)
    cardLock,    \* card row lock owner (0 = free)
    present,     \* whether a card slot exists
    cardCol,     \* column of each card slot
    cardPos,     \* custom position of each card slot
    wipLimit     \* WIP limit of each column

vars == <<pc, req, colLock, cardLock, present, cardCol, cardPos, wipLimit>>

Count(col) == Cardinality({k \in Cards : present[k] /\ cardCol[k] = col})

RankIn(rem, pos, j) == Cardinality({i \in rem : pos[i] < pos[j]})

ReorderedPositions(pos, k, others, idx) ==
    [j \in Cards |->
        IF j = k THEN idx
        ELSE IF j \in others THEN
            IF RankIn(others, pos, j) < idx THEN RankIn(others, pos, j) ELSE RankIn(others, pos, j) + 1
        ELSE pos[j]]

CrossPositions(pos, k, idx, remS, tgt) ==
    [j \in Cards |->
        IF j = k THEN idx
        ELSE IF j \in remS THEN RankIn(remS, pos, j)
        ELSE IF j \in tgt THEN IF pos[j] >= idx THEN pos[j] + 1 ELSE pos[j]
        ELSE pos[j]]

ReleaseBoardLocks(lock, b) ==
    [c \in Columns |-> IF BoardOf(c) = b THEN 0 ELSE lock[c]]

Init ==
    /\ pc = [p \in Procs |-> 0]
    /\ req = [p \in Procs |->
                [kind |-> "idle", card |-> 1, target |-> 1, hasIndex |-> FALSE,
                 index |-> 0, newLimit |-> 2, board |-> 1, lockIdx |-> 1]]
    /\ colLock = [c \in Columns |-> 0]
    /\ cardLock = [k \in Cards |-> 0]
    /\ present = [k \in Cards |-> k <= 2]
    /\ cardCol = [k \in Cards |-> IF k = 1 THEN 1 ELSE 2]
    /\ cardPos = [k \in Cards |-> 0]
    /\ wipLimit = [c \in Columns |-> 2]

\* ---------------------------------------------------------------------------
\* Start actions: a process with no active transaction chooses a request.
\* ---------------------------------------------------------------------------

StartCreate(p) ==
    /\ pc[p] = 0
    /\ \E c \in BoardOneColumns :
         /\ req' = [req EXCEPT ![p] =
                       [kind |-> "create", card |-> 1, target |-> c, hasIndex |-> FALSE,
                        index |-> 0, newLimit |-> 2, board |-> BoardOf(c), lockIdx |-> 1]]
    /\ pc' = [pc EXCEPT ![p] = 10]
    /\ UNCHANGED <<colLock, cardLock, present, cardCol, cardPos, wipLimit>>

StartMove(p) ==
    /\ pc[p] = 0
    /\ \E k \in Cards, t \in Columns, hasIdx \in BOOLEAN, idx \in 0..2 :
         /\ present[k]
         /\ req' = [req EXCEPT ![p] =
                       [kind |-> "move", card |-> k, target |-> t, hasIndex |-> hasIdx,
                        index |-> idx, newLimit |-> 2, board |-> BoardOf(cardCol[k]),
                        lockIdx |-> 1]]
    /\ pc' = [pc EXCEPT ![p] = 20]
    /\ UNCHANGED <<colLock, cardLock, present, cardCol, cardPos, wipLimit>>

StartDelete(p) ==
    /\ pc[p] = 0
    /\ \E k \in Cards :
         /\ present[k]
         /\ req' = [req EXCEPT ![p] =
                       [kind |-> "delete", card |-> k, target |-> 1, hasIndex |-> FALSE,
                        index |-> 0, newLimit |-> 2, board |-> BoardOf(cardCol[k]),
                        lockIdx |-> 1]]
    /\ pc' = [pc EXCEPT ![p] = 20]
    /\ UNCHANGED <<colLock, cardLock, present, cardCol, cardPos, wipLimit>>

StartUpdate(p) ==
    /\ pc[p] = 0
    /\ \E c \in BoardOneColumns, l \in 1..2 :
         /\ req' = [req EXCEPT ![p] =
                       [kind |-> "update", card |-> 1, target |-> c, hasIndex |-> FALSE,
                        index |-> 0, newLimit |-> l, board |-> BoardOf(c), lockIdx |-> 1]]
    /\ pc' = [pc EXCEPT ![p] = 40]
    /\ UNCHANGED <<colLock, cardLock, present, cardCol, cardPos, wipLimit>>

\* ---------------------------------------------------------------------------
\* createCard: lock column -> count/check/append under the lock -> release.
\* ---------------------------------------------------------------------------

AcquireCreateColumn(p) ==
    /\ pc[p] = 10
    /\ colLock[req[p].target] = 0
    /\ colLock' = [colLock EXCEPT ![req[p].target] = p]
    /\ pc' = [pc EXCEPT ![p] = 11]
    /\ UNCHANGED <<req, cardLock, present, cardCol, cardPos, wipLimit>>

CommitCreate(p) ==
    /\ pc[p] = 11
    /\ LET c == req[p].target IN
       /\ \/ /\ Count(c) < wipLimit[c]
             /\ \E k \in Cards :
                  /\ ~present[k]
                  /\ present' = [present EXCEPT ![k] = TRUE]
                  /\ cardCol' = [cardCol EXCEPT ![k] = c]
                  /\ cardPos' = [cardPos EXCEPT ![k] = Count(c)]
          \/ /\ ~(Count(c) < wipLimit[c] /\ \E k \in Cards : ~present[k])
             /\ UNCHANGED <<present, cardCol, cardPos>>
       /\ colLock' = [colLock EXCEPT ![c] = 0]
    /\ pc' = [pc EXCEPT ![p] = 99]
    /\ UNCHANGED <<req, cardLock, wipLimit>>

\* ---------------------------------------------------------------------------
\* moveCard / deleteCard: read boardId (no lock), lock board columns ascending,
\* lock card row, then write under the locks.
\* ---------------------------------------------------------------------------

AcquireBoardColumn(p) ==
    /\ pc[p] = 20
    /\ LET b == req[p].board
           cols == BoardCols(b)
           i == req[p].lockIdx
           c == cols[i]
       IN
       /\ colLock[c] = 0
       /\ colLock' = [colLock EXCEPT ![c] = p]
       /\ req' = [req EXCEPT ![p].lockIdx = i + 1]
       /\ pc' = [pc EXCEPT ![p] = IF i = Len(cols) THEN 21 ELSE 20]
    /\ UNCHANGED <<cardLock, present, cardCol, cardPos, wipLimit>>

AcquireCard(p) ==
    /\ pc[p] = 21
    /\ present[req[p].card]
    /\ cardLock[req[p].card] = 0
    /\ cardLock' = [cardLock EXCEPT ![req[p].card] = p]
    /\ pc' = [pc EXCEPT ![p] = 22]
    /\ UNCHANGED <<req, colLock, present, cardCol, cardPos, wipLimit>>

AbortMissingCard(p) ==
    /\ pc[p] = 21
    /\ ~present[req[p].card]
    /\ colLock' = ReleaseBoardLocks(colLock, req[p].board)
    /\ pc' = [pc EXCEPT ![p] = 99]
    /\ UNCHANGED <<req, cardLock, present, cardCol, cardPos, wipLimit>>

CommitMove(p) ==
    /\ pc[p] = 22
    /\ req[p].kind = "move"
    /\ LET k == req[p].card
           s == cardCol[k]
           t == req[p].target
           b == req[p].board
           targetCount == Count(t)
           sourceCount == Count(s)
           hasIdx == req[p].hasIndex
           requested == req[p].index
           idx == IF t = s THEN requested ELSE IF hasIdx THEN requested ELSE targetCount
           sameValid == BoardOf(t) = b /\ t = s /\ hasIdx /\ requested < sourceCount
           crossValid == BoardOf(t) = b /\ t # s /\ targetCount < wipLimit[t] /\ idx <= targetCount
       IN
       /\ \/ /\ sameValid
             /\ LET others == {j \in Cards : present[j] /\ cardCol[j] = s /\ j # k}
                IN
                /\ cardPos' = ReorderedPositions(cardPos, k, others, requested)
                /\ UNCHANGED <<present, cardCol, wipLimit>>
          \/ /\ crossValid
             /\ LET remS == {j \in Cards : present[j] /\ cardCol[j] = s /\ j # k}
                    tgt == {j \in Cards : present[j] /\ cardCol[j] = t}
                IN
                /\ cardCol' = [cardCol EXCEPT ![k] = t]
                /\ cardPos' = CrossPositions(cardPos, k, idx, remS, tgt)
                /\ UNCHANGED <<present, wipLimit>>
          \/ /\ ~(sameValid \/ crossValid)
             /\ UNCHANGED <<present, cardCol, cardPos, wipLimit>>
       /\ colLock' = ReleaseBoardLocks(colLock, b)
       /\ cardLock' = [cardLock EXCEPT ![k] = 0]
    /\ pc' = [pc EXCEPT ![p] = 99]
    /\ UNCHANGED <<req>>

CommitDelete(p) ==
    /\ pc[p] = 22
    /\ req[p].kind = "delete"
    /\ LET k == req[p].card
           s == cardCol[k]
           rem == {j \in Cards : present[j] /\ cardCol[j] = s /\ j # k}
       IN
       /\ present' = [present EXCEPT ![k] = FALSE]
       /\ cardPos' = [j \in Cards |-> IF j \in rem THEN RankIn(rem, cardPos, j) ELSE cardPos[j]]
    /\ colLock' = ReleaseBoardLocks(colLock, req[p].board)
    /\ cardLock' = [cardLock EXCEPT ![req[p].card] = 0]
    /\ pc' = [pc EXCEPT ![p] = 99]
    /\ UNCHANGED <<req, cardCol, wipLimit>>

\* ---------------------------------------------------------------------------
\* updateColumn: lock column -> count/check/write under the lock -> release.
\* ---------------------------------------------------------------------------

AcquireUpdateColumn(p) ==
    /\ pc[p] = 40
    /\ colLock[req[p].target] = 0
    /\ colLock' = [colLock EXCEPT ![req[p].target] = p]
    /\ pc' = [pc EXCEPT ![p] = 41]
    /\ UNCHANGED <<req, cardLock, present, cardCol, cardPos, wipLimit>>

CommitUpdate(p) ==
    /\ pc[p] = 41
    /\ LET c == req[p].target IN
       /\ IF req[p].newLimit >= Count(c)
          THEN wipLimit' = [wipLimit EXCEPT ![c] = req[p].newLimit]
          ELSE wipLimit' = wipLimit
       /\ colLock' = [colLock EXCEPT ![c] = 0]
    /\ pc' = [pc EXCEPT ![p] = 99]
    /\ UNCHANGED <<req, cardLock, present, cardCol, cardPos>>

Done ==
    /\ \A p \in Procs : pc[p] = 99
    /\ UNCHANGED vars

Next ==
    \/ \E p \in Procs : StartCreate(p)
    \/ \E p \in Procs : StartMove(p)
    \/ \E p \in Procs : StartDelete(p)
    \/ \E p \in Procs : StartUpdate(p)
    \/ \E p \in Procs : AcquireCreateColumn(p)
    \/ \E p \in Procs : CommitCreate(p)
    \/ \E p \in Procs : AcquireBoardColumn(p)
    \/ \E p \in Procs : AcquireCard(p)
    \/ \E p \in Procs : AbortMissingCard(p)
    \/ \E p \in Procs : CommitMove(p)
    \/ \E p \in Procs : CommitDelete(p)
    \/ \E p \in Procs : AcquireUpdateColumn(p)
    \/ \E p \in Procs : CommitUpdate(p)
    \/ Done

Spec == Init /\ [][Next]_vars

\* ---------------------------------------------------------------------------
\* Properties checked after every step.
\* ---------------------------------------------------------------------------

I1 ==
    \A c \in Columns : Count(c) <= wipLimit[c]

I2 ==
    \A c \in Columns :
        {cardPos[k] : k \in {x \in Cards : present[x] /\ cardCol[x] = c}} = 0 .. (Count(c) - 1)

I3 ==
    \A k \in Cards :
        present[k] => cardCol[k] \in BoardOneColumns

TypeOK ==
    /\ pc \in [Procs -> {0, 10, 11, 20, 21, 22, 40, 41, 99}]
    /\ colLock \in [Columns -> (Procs \cup {0})]
    /\ cardLock \in [Cards -> (Procs \cup {0})]
    /\ present \in [Cards -> BOOLEAN]
    /\ cardCol \in [Cards -> Columns]
    /\ cardPos \in [Cards -> 0..2]
    /\ wipLimit \in [Columns -> 1..2]

====
