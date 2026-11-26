UPDATE project_publication
SET public_body = JSON_MERGE_PATCH(public_body, JSON_OBJECT(
    'beneficiary', '社区图书角面向辖区儿童及其家庭免费开放。',
    'budgetSummary', '演示预算：图书 6,000 元，桌椅 3,000 元，共读材料 1,000 元。',
    'progressSummary', '演示进展：已完成场地确认和书目征集，正在筹集图书与共读材料。'
))
WHERE project_id = '30000000-0000-4000-8000-000000000001' AND revision = 1;
