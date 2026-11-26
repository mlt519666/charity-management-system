CREATE TABLE pig (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    user_id char(36) NOT NULL UNIQUE,
    appearance varchar(32) NOT NULL DEFAULT 'PINK_DEFAULT',
    growth_points integer NOT NULL DEFAULT 0 CHECK (growth_points >= 0),
    feed_balance integer NOT NULL DEFAULT 0 CHECK (feed_balance >= 0),
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);

CREATE TABLE growth_rule (
    version integer PRIMARY KEY CHECK (version > 0),
    points_per_feed integer NOT NULL CHECK (points_per_feed > 0),
    effective_at datetime(6) NOT NULL UNIQUE
);
INSERT INTO growth_rule VALUES (1, 10, '2000-01-01 00:00:00');

CREATE TABLE feed_grant (
    pig_id char(36),
    business_date date,
    rule_version integer NOT NULL,
    PRIMARY KEY(pig_id,business_date),
    FOREIGN KEY (pig_id) REFERENCES pig(id),
    FOREIGN KEY (rule_version) REFERENCES growth_rule(version)
);

CREATE TABLE feeding_event (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    pig_id char(36) NOT NULL,
    event_key char(36) NOT NULL,
    point_delta integer NOT NULL CHECK (point_delta > 0),
    rule_version integer NOT NULL,
    balance_after integer NOT NULL CHECK (balance_after >= 0),
    points_after integer NOT NULL CHECK (points_after >= 0),
    occurred_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE(pig_id,event_key),
    FOREIGN KEY (pig_id) REFERENCES pig(id),
    FOREIGN KEY (rule_version) REFERENCES growth_rule(version)
);

CREATE TABLE support_ticket (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    requester_id char(36),
    project_id char(36),
    case_kind varchar(24) NOT NULL,
    state varchar(16) NOT NULL CHECK (state IN ('OPEN','INVESTIGATING','RESOLVED','CLOSED')),
    created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY (requester_id) REFERENCES app_user(id),
    FOREIGN KEY (project_id) REFERENCES project(id)
);

CREATE TABLE donation_memory (
    donation_id char(36) PRIMARY KEY,
    user_id char(36) NOT NULL,
    occurred_at datetime(6) NOT NULL,
    animation_seen_at datetime(6),
    FOREIGN KEY (donation_id) REFERENCES donation(id),
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);
CREATE INDEX ix_donation_memory_timeline ON donation_memory (user_id,occurred_at DESC,donation_id DESC);
