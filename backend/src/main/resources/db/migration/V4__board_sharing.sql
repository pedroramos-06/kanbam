-- V4: board ownership and sharing memberships.
-- Fresh database (approved V2 schema exception): every board has an owner from
-- creation, and the owner is also stored as the single `owner` membership row.
ALTER TABLE boards ADD COLUMN owner_id BIGINT NOT NULL;
ALTER TABLE boards ADD CONSTRAINT fk_boards_owner FOREIGN KEY (owner_id) REFERENCES users (id);

CREATE TABLE board_members (
    board_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    role VARCHAR(16) NOT NULL,
    CONSTRAINT pk_board_members PRIMARY KEY (board_id, user_id),
    CONSTRAINT fk_board_members_board FOREIGN KEY (board_id) REFERENCES boards (id) ON DELETE CASCADE,
    CONSTRAINT fk_board_members_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT board_members_role_check CHECK (role IN ('owner', 'member'))
);
