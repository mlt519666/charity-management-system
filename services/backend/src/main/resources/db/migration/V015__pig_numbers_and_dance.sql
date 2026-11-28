CREATE TABLE pig_number (
    serial BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id CHAR(36) NOT NULL UNIQUE,
    registered_on DATE NOT NULL,
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);

INSERT INTO pig_number(user_id,registered_on)
SELECT u.id,DATE(u.created_at + INTERVAL 8 HOUR)
FROM app_user u JOIN pig p ON p.user_id=u.id
ORDER BY u.created_at,u.id;

CREATE VIEW pig_public_identity AS
SELECT user_id,CONCAT('P',DATE_FORMAT(registered_on,'%Y%m%d'),'-',
    LPAD(serial,GREATEST(4,CHAR_LENGTH(serial)),'0')) pig_number
FROM pig_number;
