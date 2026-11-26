CREATE TABLE local_account (
    user_id char(36) PRIMARY KEY,
    account_name varchar(40) CHARACTER SET ascii COLLATE ascii_bin UNIQUE NOT NULL,
    password_salt binary(16) NOT NULL,
    password_hash binary(32) NOT NULL,
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);

ALTER TABLE review_request ADD COLUMN reviewed_by char(36),
    ADD FOREIGN KEY (reviewed_by) REFERENCES staff_identity(id);

CREATE TABLE platform_role_assignment (
    staff_id char(36) PRIMARY KEY,
    role_code varchar(24) NOT NULL CHECK (role_code IN ('SYSTEM_ADMIN','REVIEWER','FINANCE','AUDITOR')),
    FOREIGN KEY (staff_id) REFERENCES staff_identity(id)
);
