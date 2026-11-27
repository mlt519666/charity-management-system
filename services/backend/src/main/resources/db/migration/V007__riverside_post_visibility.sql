ALTER TABLE plaza_post
    ADD COLUMN signature varchar(36) NOT NULL DEFAULT '',
    ADD COLUMN is_public boolean NOT NULL DEFAULT true;
