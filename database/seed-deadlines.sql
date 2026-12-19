-- Sample regulatory compliance deadlines by industry & location.
-- Replace @user_id with a valid id from the `users` table before running directly,
-- or click "Load Industry Deadlines" inside /deadlines in the web UI.

SET @user_id = 1;

INSERT INTO deadlines (user_id, title, type, due_date, status) VALUES
  (@user_id, 'Annual Corporate Income Tax Return (NBR)', 'Tax', DATE_ADD(CURDATE(), INTERVAL 30 DAY), 'Pending'),
  (@user_id, 'Monthly VAT Return (Mushak 9.1)', 'Tax', DATE_ADD(CURDATE(), INTERVAL 15 DAY), 'Pending'),
  (@user_id, 'Trade License Renewal (City Corporation)', 'License', DATE_ADD(CURDATE(), INTERVAL 3 DAY), 'Pending'),
  (@user_id, 'RJSC Annual Return Filing (Schedule X)', 'Annual Report', DATE_ADD(CURDATE(), INTERVAL 45 DAY), 'Pending'),
  (@user_id, 'Factory / Fire Safety Compliance Renewal', 'Compliance', DATE_ADD(CURDATE(), INTERVAL 60 DAY), 'Pending');
