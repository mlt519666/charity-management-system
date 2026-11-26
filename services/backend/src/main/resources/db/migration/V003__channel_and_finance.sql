CREATE TABLE channel_project (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    project_id char(36) NOT NULL,
    channel_code varchar(24) NOT NULL,
    external_project_ref varchar(128) NOT NULL,
    state varchar(16) NOT NULL CHECK (state IN ('ACTIVE','DISABLED')),
    sync_mode varchar(16) NOT NULL CHECK (sync_mode IN ('DETAIL','AGGREGATE')),
    UNIQUE (channel_code,external_project_ref),
    UNIQUE (id,channel_code),
    FOREIGN KEY (project_id) REFERENCES project(id)
);
CREATE UNIQUE INDEX uq_channel_project_active ON channel_project ((CASE WHEN state='ACTIVE' THEN project_id ELSE NULL END));

CREATE TABLE channel_handoff (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    channel_project_id char(36) NOT NULL,
    user_id char(36) NOT NULL,
    consent_id char(36) NOT NULL,
    idem_key char(36) NOT NULL,
    expires_at datetime(6) NOT NULL,
    created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE (user_id,idem_key),
    FOREIGN KEY (channel_project_id) REFERENCES channel_project(id),
    FOREIGN KEY (user_id) REFERENCES app_user(id),
    FOREIGN KEY (consent_id) REFERENCES consent_record(id)
);

CREATE TABLE channel_event (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    channel_code varchar(24) NOT NULL,
    event_ref varchar(128) NOT NULL,
    body_hash binary(32) NOT NULL,
    payload json NOT NULL,
    status varchar(16) NOT NULL DEFAULT 'RECEIVED'
        CHECK (status IN ('RECEIVED','WAIT_DEP','APPLIED','CONFLICT','FAILED')),
    received_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE (channel_code,event_ref)
);

CREATE TABLE channel_event_conflict (
    original_event_id char(36),
    body_hash binary(32),
    payload json NOT NULL,
    received_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY(original_event_id,body_hash),
    FOREIGN KEY (original_event_id) REFERENCES channel_event(id)
);

CREATE TABLE donation (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    channel_project_id char(36) NOT NULL,
    channel_code varchar(24) NOT NULL,
    provider_txn varchar(128) NOT NULL,
    source_handoff_id char(36) NOT NULL UNIQUE,
    user_id char(36) NOT NULL,
    paid_fen bigint NOT NULL CHECK (paid_fen > 0),
    refunded_fen bigint NOT NULL DEFAULT 0,
    paid_at datetime(6) NOT NULL,
    CHECK (refunded_fen BETWEEN 0 AND paid_fen),
    FOREIGN KEY (channel_project_id,channel_code) REFERENCES channel_project(id,channel_code),
    UNIQUE (channel_code,provider_txn),
    UNIQUE (id,channel_code),
    FOREIGN KEY (source_handoff_id) REFERENCES channel_handoff(id),
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);
CREATE INDEX ix_donation_user_time ON donation (user_id,paid_at DESC,id DESC);
CREATE INDEX ix_donation_channel_project ON donation (channel_project_id);

CREATE TABLE donation_refund (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    donation_id char(36) NOT NULL,
    channel_code varchar(24) NOT NULL,
    provider_ref varchar(128) NOT NULL,
    refund_fen bigint NOT NULL CHECK (refund_fen > 0),
    confirmed_at datetime(6) NOT NULL,
    UNIQUE (channel_code,provider_ref),
    FOREIGN KEY (donation_id,channel_code) REFERENCES donation(id,channel_code)
);

CREATE TABLE finance_entry (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    donation_id char(36) NOT NULL,
    event_id char(36) NOT NULL UNIQUE,
    kind varchar(8) NOT NULL,
    delta_fen bigint NOT NULL,
    effective_at datetime(6) NOT NULL,
    CHECK ((kind='PAY' AND delta_fen > 0) OR (kind='REFUND' AND delta_fen < 0)),
    FOREIGN KEY (donation_id) REFERENCES donation(id),
    FOREIGN KEY (event_id) REFERENCES channel_event(id)
);
CREATE INDEX ix_finance_entry_donation ON finance_entry(donation_id,effective_at,id);

CREATE TABLE recon_batch (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    channel_code varchar(24) NOT NULL,
    bill_date date NOT NULL,
    file_sha256 binary(32) NOT NULL,
    status varchar(24) NOT NULL CHECK (status IN ('RECEIVED','MATCHED','DIFFERENCES','SEALED')),
    created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE(channel_code,bill_date,file_sha256)
);

CREATE TABLE recon_line (
    batch_id char(36),
    line_no integer CHECK (line_no > 0),
    provider_key varchar(128) NOT NULL,
    record_kind varchar(8) NOT NULL CHECK (record_kind IN ('PAY','REFUND')),
    amount_fen bigint NOT NULL CHECK (amount_fen > 0),
    result varchar(24) NOT NULL CHECK (result IN ('MATCH','MISSING','AMOUNT_DIFF','STATE_DIFF','PROJECT_DIFF')),
    PRIMARY KEY(batch_id,line_no),
    FOREIGN KEY (batch_id) REFERENCES recon_batch(id)
);
