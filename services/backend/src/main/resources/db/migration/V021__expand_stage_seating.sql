ALTER TABLE show_attendance
    DROP CHECK show_attendance_chk_1,
    MODIFY seat int NOT NULL,
    ADD CONSTRAINT show_attendance_nonnegative CHECK (seat >= 0);

CREATE TABLE show_performer (
    project_id char(36) NOT NULL,
    user_id char(36) NOT NULL,
    slot tinyint NOT NULL CHECK (slot BETWEEN 0 AND 2),
    act varchar(12) NOT NULL CHECK (act IN ('SING','DANCE','ACROBAT')),
    PRIMARY KEY (project_id,user_id),
    UNIQUE (project_id,slot),
    FOREIGN KEY (project_id) REFERENCES fundraising_show(project_id),
    FOREIGN KEY (user_id) REFERENCES app_user(id)
);
