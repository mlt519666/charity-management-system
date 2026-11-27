ALTER TABLE plaza_presence
    ADD COLUMN river_distance double NOT NULL DEFAULT 4,
    ADD COLUMN bank_offset double NOT NULL DEFAULT 7.2,
    ADD COLUMN gesture varchar(8),
    ADD COLUMN gesture_target char(36),
    ADD COLUMN gesture_at datetime(6);
