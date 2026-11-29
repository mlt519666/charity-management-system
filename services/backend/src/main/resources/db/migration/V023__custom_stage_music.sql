CREATE TABLE stage_track (
    id CHAR(36) PRIMARY KEY,
    title VARCHAR(90) NOT NULL,
    mime_type VARCHAR(24) NOT NULL,
    audio LONGBLOB NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
);

CREATE TABLE stage_music_preference (
    id TINYINT PRIMARY KEY,
    track_id CHAR(36),
    FOREIGN KEY(track_id) REFERENCES stage_track(id)
);
INSERT INTO stage_music_preference(id,track_id) VALUES(1,NULL);

ALTER TABLE fundraising_show ADD COLUMN track_id CHAR(36),
    ADD FOREIGN KEY (track_id) REFERENCES stage_track(id);
