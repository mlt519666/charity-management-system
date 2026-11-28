CREATE TABLE river_interaction (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    actor_id CHAR(36) NOT NULL,
    target_id CHAR(36) NOT NULL,
    gesture VARCHAR(16) NOT NULL,
    occurred_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    INDEX (actor_id, occurred_at),
    INDEX (target_id, occurred_at),
    FOREIGN KEY (actor_id) REFERENCES app_user(id),
    FOREIGN KEY (target_id) REFERENCES app_user(id)
);

CREATE TABLE river_friend (
    user_id CHAR(36) NOT NULL,
    friend_id CHAR(36) NOT NULL,
    PRIMARY KEY (user_id, friend_id),
    FOREIGN KEY (user_id) REFERENCES app_user(id),
    FOREIGN KEY (friend_id) REFERENCES app_user(id)
);
