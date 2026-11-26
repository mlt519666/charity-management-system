INSERT INTO project (id,org_id,fundraise_status) VALUES
    ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','OPEN');
INSERT INTO project_version (project_id,revision,title,summary,target_fen,starts_at,ends_at,filing_no)
VALUES ('30000000-0000-4000-8000-000000000003',1,'公益功德箱',
        '模拟捐赠流向青禾社区活动材料专项。',600000,NOW()-INTERVAL 1 DAY,NOW()+INTERVAL 10 YEAR,'DEMO-BOX');
UPDATE project SET published_revision=1 WHERE id='30000000-0000-4000-8000-000000000003';
INSERT INTO project_publication (project_id,revision,public_body)
SELECT project_id,revision,JSON_OBJECT('title',title,'summary',summary,'category','MERIT_BOX',
    'beneficiary','青禾社区居民','budgetSummary','用于社区共读、公园清洁等公益活动材料。')
FROM project_version WHERE project_id='30000000-0000-4000-8000-000000000003';
INSERT INTO channel_project (id,project_id,channel_code,external_project_ref,state,sync_mode)
VALUES ('50000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000003','MOCK','demo-merit-box','ACTIVE','DETAIL');
