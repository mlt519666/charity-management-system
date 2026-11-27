UPDATE project_version
SET title='爱心箱'
WHERE project_id='30000000-0000-4000-8000-000000000003'
  AND revision=1 AND title='公益功德箱';

UPDATE project_publication
SET public_body=JSON_SET(public_body,'$.title','爱心箱')
WHERE project_id='30000000-0000-4000-8000-000000000003'
  AND revision=1 AND public_body->>'$.title'='公益功德箱';
