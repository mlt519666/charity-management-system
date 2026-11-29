CREATE TABLE fundraising_show (
    project_id char(36) PRIMARY KEY,
    starts_at datetime(6) NOT NULL,
    ends_at datetime(6) NOT NULL,
    CHECK (ends_at>starts_at),
    FOREIGN KEY (project_id) REFERENCES project(id),
    INDEX (ends_at)
);

CREATE TABLE show_attendance (
    project_id char(36) NOT NULL,
    user_id char(36) NOT NULL,
    seat tinyint NOT NULL CHECK (seat BETWEEN 0 AND 15),
    seated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    reward integer CHECK (reward BETWEEN 1 AND 100),
    PRIMARY KEY (project_id,user_id),
    UNIQUE (project_id,seat),
    FOREIGN KEY (project_id) REFERENCES fundraising_show(project_id),
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);
