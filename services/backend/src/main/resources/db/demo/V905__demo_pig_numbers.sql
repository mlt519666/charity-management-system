INSERT INTO pig_number(user_id,registered_on)
SELECT u.id,DATE(u.created_at + INTERVAL 8 HOUR)
FROM app_user u JOIN pig p ON p.user_id=u.id
LEFT JOIN pig_number n ON n.user_id=u.id
WHERE n.user_id IS NULL
ORDER BY u.created_at,u.id;
