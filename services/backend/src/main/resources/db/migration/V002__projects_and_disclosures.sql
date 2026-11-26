CREATE TABLE org_qualification (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    org_id char(36) NOT NULL,
    qual_type varchar(32) NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    status varchar(16) NOT NULL CHECK (status IN ('SUBMITTED','VERIFIED','REJECTED','REVOKED')),
    valid_to date,
    evidence_ref text NOT NULL,
    UNIQUE (org_id, qual_type, revision),
    FOREIGN KEY (org_id) REFERENCES organization(id)
);

CREATE TABLE project (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    org_id char(36) NOT NULL,
    fundraise_status varchar(24) NOT NULL CHECK (fundraise_status IN
        ('DRAFT','REVIEW','WAIT_CHANNEL','SCHEDULED','OPEN','PAUSED','CLOSED')),
    execution_status varchar(24) NOT NULL DEFAULT 'NOT_STARTED' CHECK (execution_status IN
        ('NOT_STARTED','RUNNING','CLOSE_REVIEW','CLOSED','ARCHIVED')),
    published_revision integer,
    updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE (org_id, id),
    FOREIGN KEY (org_id) REFERENCES organization(id)
);
CREATE INDEX ix_project_org ON project (org_id,updated_at DESC,id);

CREATE TABLE project_version (
    project_id char(36) NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    title varchar(120) NOT NULL,
    summary text NOT NULL,
    target_fen bigint NOT NULL CHECK (target_fen > 0),
    starts_at datetime(6) NOT NULL,
    ends_at datetime(6) NOT NULL,
    filing_no varchar(80),
    scheme json NOT NULL DEFAULT (JSON_OBJECT()),
    funding_mode varchar(16) NOT NULL DEFAULT 'AMOUNT' CHECK (funding_mode IN ('AMOUNT','UNIT')),
    unit_fen bigint,
    total_units integer,
    CHECK (ends_at > starts_at),
    CHECK ((funding_mode='AMOUNT' AND unit_fen IS NULL AND total_units IS NULL)
        OR (funding_mode='UNIT' AND unit_fen IS NOT NULL AND total_units IS NOT NULL
            AND unit_fen > 0 AND total_units > 0 AND CAST(unit_fen AS DECIMAL(38,0)) * total_units = target_fen)),
    PRIMARY KEY (project_id, revision),
    FOREIGN KEY (project_id) REFERENCES project(id)
);
ALTER TABLE project ADD FOREIGN KEY (id, published_revision) REFERENCES project_version (project_id, revision);

CREATE TABLE project_grant (
    org_id char(36) NOT NULL,
    project_id char(36) NOT NULL,
    staff_id char(36) NOT NULL,
    capability varchar(40) NOT NULL,
    PRIMARY KEY (project_id, staff_id, capability),
    FOREIGN KEY (org_id, project_id) REFERENCES project(org_id, id),
    FOREIGN KEY (org_id, staff_id) REFERENCES org_member(org_id, staff_id)
);

CREATE TABLE review_request (
    id char(36) PRIMARY KEY DEFAULT (UUID()),
    project_id char(36) NOT NULL,
    subject_revision integer NOT NULL,
    requested_by char(36) NOT NULL,
    state varchar(16) NOT NULL CHECK (state IN ('SUBMITTED','RETURNED','REJECTED','APPROVED','APPLIED')),
    FOREIGN KEY(project_id,subject_revision) REFERENCES project_version(project_id,revision),
    FOREIGN KEY (requested_by) REFERENCES staff_identity(id)
);
CREATE UNIQUE INDEX uq_project_active_review ON review_request ((CASE WHEN state IN ('SUBMITTED','APPROVED') THEN project_id ELSE NULL END));

CREATE TABLE project_publication (
    project_id char(36) NOT NULL,
    revision integer NOT NULL,
    public_body json NOT NULL,
    published_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (project_id,revision),
    FOREIGN KEY (project_id,revision) REFERENCES project_version(project_id,revision)
);
