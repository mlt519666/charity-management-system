CREATE TABLE local_staff_login (
    user_id CHAR(36) PRIMARY KEY,
    staff_id CHAR(36) NOT NULL UNIQUE,
    FOREIGN KEY (user_id) REFERENCES app_user(id),
    FOREIGN KEY (staff_id) REFERENCES staff_identity(id)
);

CREATE TABLE local_staff_enrollment (
    code_hash BINARY(32) PRIMARY KEY,
    role_code VARCHAR(24) NOT NULL CHECK (role_code IN ('SYSTEM_ADMIN','REVIEWER','FINANCE','AUDITOR')),
    expires_at DATETIME(6) NOT NULL,
    claimed_by CHAR(36) NULL,
    FOREIGN KEY (claimed_by) REFERENCES staff_identity(id)
);
