CREATE TABLE staff_registration_roster (
    staff_number VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    code_salt BINARY(16) NOT NULL,
    code_hash BINARY(32) NOT NULL,
    role_code VARCHAR(24) NOT NULL CHECK (role_code IN ('SYSTEM_ADMIN','REVIEWER','FINANCE','AUDITOR')),
    expires_at DATETIME(6) NOT NULL,
    revoked_at DATETIME(6),
    claimed_by CHAR(36) UNIQUE,
    FOREIGN KEY (claimed_by) REFERENCES staff_identity(id)
);
