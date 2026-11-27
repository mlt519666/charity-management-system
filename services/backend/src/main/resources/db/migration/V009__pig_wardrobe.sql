ALTER TABLE pig ADD COLUMN worn_outfit varchar(25);

CREATE TABLE pig_outfit (
    pig_id char(36) NOT NULL,
    outfit varchar(25) NOT NULL,
    redeemed_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (pig_id,outfit),
    FOREIGN KEY (pig_id) REFERENCES pig(id)
);
