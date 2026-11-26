ALTER TABLE review_request ADD COLUMN review_note varchar(500);
ALTER TABLE org_qualification ADD COLUMN review_note varchar(500);
ALTER TABLE support_ticket ADD COLUMN body varchar(1000) NOT NULL DEFAULT '';
ALTER TABLE support_ticket ADD COLUMN resolution varchar(1000);

CREATE TABLE project_update (
    id char(36) PRIMARY KEY,
    project_id char(36) NOT NULL,
    kind varchar(16) NOT NULL CHECK (kind IN ('PROGRESS','CLOSE')),
    body varchar(1200) NOT NULL,
    state varchar(16) NOT NULL DEFAULT 'SUBMITTED' CHECK (state IN ('SUBMITTED','PUBLISHED','REJECTED')),
    review_note varchar(500),
    created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    published_at datetime(6),
    FOREIGN KEY (project_id) REFERENCES project(id),
    INDEX ix_project_updates (project_id,state,published_at)
);

CREATE TABLE plaza_presence (
    user_id char(36) PRIMARY KEY,
    last_seen datetime(6) NOT NULL,
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);

CREATE TABLE plaza_post (
    id char(36) PRIMARY KEY,
    user_id char(36) NOT NULL,
    kind varchar(16) NOT NULL CHECK (kind IN ('WISH','LAMP')),
    body varchar(300) NOT NULL,
    state varchar(16) NOT NULL DEFAULT 'SUBMITTED' CHECK (state IN ('SUBMITTED','PUBLISHED','REJECTED','HIDDEN')),
    created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    published_at datetime(6),
    FOREIGN KEY (user_id) REFERENCES app_user(id),
    INDEX ix_plaza_post_public (state,published_at)
);

CREATE TABLE plaza_reaction (
    post_id char(36) NOT NULL,
    user_id char(36) NOT NULL,
    PRIMARY KEY (post_id,user_id),
    FOREIGN KEY (post_id) REFERENCES plaza_post(id),
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);

ALTER TABLE support_ticket ADD COLUMN post_id char(36),
    ADD FOREIGN KEY (post_id) REFERENCES plaza_post(id);

CREATE TABLE donation_ticket (
    donation_id char(36) PRIMARY KEY,
    state varchar(16) NOT NULL DEFAULT 'REQUESTED' CHECK (state IN ('REQUESTED','ISSUED','VOID')),
    requested_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    issued_at datetime(6),
    FOREIGN KEY (donation_id) REFERENCES donation(id)
);
