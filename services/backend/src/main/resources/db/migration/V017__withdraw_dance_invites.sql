ALTER TABLE river_dance_invite
    DROP CHECK river_dance_invite_chk_1,
    ADD CONSTRAINT ck_river_dance_invite_state CHECK (state IN ('PENDING','ACCEPTED','DECLINED','WITHDRAWN'));
