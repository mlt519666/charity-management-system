CREATE TABLE remembered_device (
    token_hash BINARY(32) PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    role_code VARCHAR(12) NOT NULL,
    session_version BIGINT NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    INDEX (expires_at),
    INDEX (user_id),
    FOREIGN KEY (user_id) REFERENCES local_account(user_id)
);

ALTER TABLE platform_role_assignment DROP CHECK platform_role_assignment_chk_1,
    ADD CONSTRAINT platform_role_allowed CHECK (role_code IN ('SYSTEM_ADMIN','REVIEWER','FINANCE','AUDITOR','ORG_REGISTRAR'));
ALTER TABLE staff_registration_roster DROP CHECK staff_registration_roster_chk_1,
    ADD CONSTRAINT roster_role_allowed CHECK (role_code IN ('SYSTEM_ADMIN','REVIEWER','FINANCE','AUDITOR','ORG_REGISTRAR'));

ALTER TABLE organization_registration_profile ADD COLUMN enabled BOOLEAN NOT NULL DEFAULT TRUE;

INSERT IGNORE INTO organization_registration_profile(credit_code,organization,evidence_ref,valid_to,enabled)
SELECT UPPER(o.credit_code),o.name,q.evidence_ref,q.valid_to,o.status='VERIFIED' AND q.status='VERIFIED'
FROM organization o JOIN org_qualification q ON q.org_id=o.id AND q.qual_type='FUNDRAISING'
WHERE q.valid_to IS NOT NULL
  AND o.credit_code REGEXP '^[A-Za-z0-9]{18}$' AND q.evidence_ref IS NOT NULL AND q.evidence_ref<>''
  AND q.revision=(SELECT MAX(latest.revision) FROM org_qualification latest
    WHERE latest.org_id=o.id AND latest.qual_type='FUNDRAISING');
