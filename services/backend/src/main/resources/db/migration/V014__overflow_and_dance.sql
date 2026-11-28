ALTER TABLE local_account
    ADD COLUMN recovery_expires_at datetime(6),
    ADD COLUMN session_version bigint NOT NULL DEFAULT 0;

CREATE TABLE overflow_receipt (
    event_id char(36) PRIMARY KEY,
    donation_id char(36) NOT NULL,
    refund_fen bigint NOT NULL CHECK (refund_fen > 0),
    project_title varchar(255) NOT NULL,
    organization varchar(255) NOT NULL,
    issued_at datetime(6) NOT NULL,
    FOREIGN KEY (event_id) REFERENCES channel_event(id),
    FOREIGN KEY (donation_id) REFERENCES donation(id)
);

CREATE TABLE river_dance (
    id char(36) PRIMARY KEY,
    leader_id char(36) NOT NULL,
    starts_at datetime(6) NOT NULL,
    ends_at datetime(6) NOT NULL,
    INDEX (ends_at),
    FOREIGN KEY (leader_id) REFERENCES app_user(id)
);

CREATE TABLE river_dance_member (
    dance_id char(36) NOT NULL,
    user_id char(36) NOT NULL,
    PRIMARY KEY (dance_id,user_id),
    INDEX (user_id),
    FOREIGN KEY (dance_id) REFERENCES river_dance(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);
