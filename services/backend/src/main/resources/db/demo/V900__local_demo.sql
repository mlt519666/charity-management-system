INSERT INTO app_user (id,nickname,age_band)
VALUES ('10000000-0000-4000-8000-000000000001','公益体验者','ADULT'),
       ('10000000-0000-4000-8000-000000000002','另一位体验者','ADULT');
INSERT INTO user_privacy (user_id) SELECT id FROM app_user;

INSERT INTO organization (id,credit_code,name,status)
VALUES ('20000000-0000-4000-8000-000000000001','DEMO-ORG-000000001','青禾社区公益中心','VERIFIED'),
       ('20000000-0000-4000-8000-000000000002','DEMO-ORG-000000002','第二演示组织','VERIFIED');
INSERT INTO staff_identity (id,issuer,subject)
VALUES ('40000000-0000-4000-8000-000000000001','local-demo','organization'),
       ('40000000-0000-4000-8000-000000000002','local-demo','platform');
INSERT INTO org_member VALUES
    ('20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','ACTIVE');

INSERT INTO project (id,org_id,fundraise_status) VALUES
    ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','OPEN'),
    ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','DRAFT');
INSERT INTO project_version (project_id,revision,title,summary,target_fen,starts_at,ends_at,filing_no)
VALUES ('30000000-0000-4000-8000-000000000001',1,'给社区孩子添一间图书角',
        '募集款项用于补充绘本、桌椅和社区共读活动材料。本项目为本地演示数据。',1000000,now()-INTERVAL 1 DAY,now()+INTERVAL 10 YEAR,'DEMO-001'),
       ('30000000-0000-4000-8000-000000000002',1,'其他组织的草稿','用于验证组织隔离。',200000,now(),now()+INTERVAL 1 DAY,NULL);
UPDATE project SET published_revision=1 WHERE id='30000000-0000-4000-8000-000000000001';
INSERT INTO project_publication (project_id,revision,public_body)
SELECT project_id,revision,JSON_OBJECT('title',title,'summary',summary)
FROM project_version WHERE project_id='30000000-0000-4000-8000-000000000001';
INSERT INTO channel_project (id,project_id,channel_code,external_project_ref,state,sync_mode)
VALUES ('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','MOCK','demo-books','ACTIVE','DETAIL');
INSERT INTO pig (user_id) SELECT id FROM app_user;
