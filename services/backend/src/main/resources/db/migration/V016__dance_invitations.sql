CREATE TABLE river_dance_invite (
    sender_id char(36) NOT NULL,
    recipient_id char(36) NOT NULL,
    id char(36) NOT NULL UNIQUE,
    expires_at datetime(6) NOT NULL,
    state varchar(12) NOT NULL CHECK (state IN ('PENDING','ACCEPTED','DECLINED')),
    PRIMARY KEY(sender_id,recipient_id),
    INDEX (recipient_id,state,expires_at),
    FOREIGN KEY (sender_id) REFERENCES app_user(id),
    FOREIGN KEY (recipient_id) REFERENCES app_user(id)
);
