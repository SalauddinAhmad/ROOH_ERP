-- The starting income and expense heads (the same as the app used before).
INSERT INTO "finance_heads" ("id", "kind", "name", "parent", "type", "price") VALUES
  ('FH-I01', 'income', 'Diary', '', 'Student', 150),
  ('FH-I02', 'income', 'Copies', '', 'Student', 40),
  ('FH-I03', 'income', 'School Cap', '', 'Student', 250),
  ('FH-I04', 'income', 'ID Card', '', 'Student', 200),
  ('FH-I05', 'income', 'Parent Card', '', 'Student', 100),
  ('FH-I06', 'income', 'Donation', '', 'General', 0),
  ('FH-I07', 'income', 'Hall Rent', '', 'General', 0),
  ('FH-I08', 'income', 'Scrap Sale', '', 'General', 0),
  ('FH-E01', 'expense', 'Advertising & Marketing', '', 'OPEX', 0),
  ('FH-E02', 'expense', 'Asset Purchase', '', 'CAPEX', 0),
  ('FH-E03', 'expense', 'Books & Notebooks', '', 'OPEX', 0),
  ('FH-E04', 'expense', 'Cleaning & Hygiene', '', 'OPEX', 0),
  ('FH-E05', 'expense', 'Daily Meal Expenses', '', 'OPEX', 0),
  ('FH-E06', 'expense', 'Utility Bills', '', 'OPEX', 0),
  ('FH-E07', 'expense', 'Electricity', 'Utility Bills', 'OPEX', 0),
  ('FH-E08', 'expense', 'Internet', 'Utility Bills', 'OPEX', 0)
ON CONFLICT DO NOTHING;
