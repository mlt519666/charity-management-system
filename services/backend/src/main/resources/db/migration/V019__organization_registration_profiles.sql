CREATE TABLE organization_registration_profile (
    credit_code VARCHAR(18) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    organization VARCHAR(150) NOT NULL,
    evidence_ref VARCHAR(500) NOT NULL,
    valid_to DATE NOT NULL
);
