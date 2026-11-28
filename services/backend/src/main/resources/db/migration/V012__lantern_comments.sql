CREATE TABLE lantern_comment (
    id CHAR(36) PRIMARY KEY,
    post_id CHAR(36) NOT NULL,
    user_id CHAR(36) NOT NULL,
    body VARCHAR(300) NOT NULL,
    hidden BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    INDEX (post_id, created_at),
    FOREIGN KEY (post_id) REFERENCES plaza_post(id),
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);
