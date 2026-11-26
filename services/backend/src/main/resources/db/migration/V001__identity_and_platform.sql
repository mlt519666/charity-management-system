CREATE TABLE app_user (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    nickname varchar(40) NOT NULL,
    age_band varchar(16) NOT NULL DEFAULT 'UNKNOWN'
        CHECK (age_band IN ('UNKNOWN','U14','TEEN','ADULT')),
    status varchar(24) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE','RESTRICTED','CLOSED')),
    created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
);

CREATE TABLE user_privacy (
    user_id char(36) PRIMARY KEY,
    donation_anonymous boolean NOT NULL DEFAULT true,
    plaza_visible boolean NOT NULL DEFAULT false,
    interaction_allowed boolean NOT NULL DEFAULT false,
    revision bigint NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);

CREATE TABLE organization (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    credit_code varchar(18) UNIQUE NOT NULL,
    name varchar(150) NOT NULL,
    status varchar(24) NOT NULL CHECK (status IN
        ('DRAFT','SUBMITTED','CORRECTION','VERIFIED','SUSPENDED','EXITED'))
);

CREATE TABLE staff_identity (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    issuer varchar(200) NOT NULL,
    subject varchar(128) NOT NULL,
    status varchar(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','DISABLED')),
    authz_epoch bigint NOT NULL DEFAULT 0,
    UNIQUE (issuer, subject)
);

CREATE TABLE org_member (
    org_id char(36),
    staff_id char(36),
    status varchar(16) NOT NULL CHECK (status IN ('INVITED','ACTIVE','DISABLED')),
    PRIMARY KEY (org_id, staff_id),
    FOREIGN KEY (org_id) REFERENCES organization(id),
    FOREIGN KEY (staff_id) REFERENCES staff_identity(id)
);

CREATE TABLE consent_record (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    user_id char(36) NOT NULL,
    purpose varchar(40) NOT NULL,
    doc_version varchar(32) NOT NULL,
    action varchar(8) NOT NULL CHECK (action IN ('GRANT','REVOKE')),
    occurred_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);
CREATE INDEX ix_consent_latest ON consent_record (user_id, purpose, occurred_at DESC, id DESC);

CREATE TABLE audit_log (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    actor_ref varchar(128) NOT NULL,
    action_code varchar(48) NOT NULL,
    target_ref varchar(128) NOT NULL,
    after_safe json NOT NULL DEFAULT (JSON_OBJECT()),
    recorded_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
);

CREATE TABLE outbox_job (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    job_type varchar(40) NOT NULL,
    dedupe_key char(36) NOT NULL,
    status varchar(16) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING','RETRY','DONE','DEAD')),
    attempt integer NOT NULL DEFAULT 0 CHECK (attempt >= 0),
    next_run_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    last_error varchar(120),
    UNIQUE(job_type, dedupe_key)
);
CREATE INDEX ix_outbox_claim ON outbox_job (job_type,next_run_at,id,status);

CREATE TABLE api_idempotency (
    scope_key varchar(200) NOT NULL,
    idem_key char(36) NOT NULL,
    request_hash binary(32) NOT NULL,
    resource_id char(36),
    expires_at datetime(6) NOT NULL DEFAULT (CURRENT_TIMESTAMP(6) + INTERVAL 24 HOUR),
    PRIMARY KEY (scope_key, idem_key)
);
