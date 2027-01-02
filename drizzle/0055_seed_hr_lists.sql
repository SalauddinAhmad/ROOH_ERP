-- The starting titles, designations and departments of the school (the same as the app used before).
INSERT INTO "hr_list_items" ("id", "kind", "name", "type") VALUES
  ('HL-T1', 'titles', 'Principal', NULL),
  ('HL-T2', 'titles', 'Academic Supervisor', NULL),
  ('HL-T3', 'titles', 'Hifz-Teacher', NULL),
  ('HL-T4', 'titles', 'Arabic-Teacher', NULL),
  ('HL-T5', 'titles', 'General-Teacher', NULL),
  ('HL-D1', 'designations', 'Class Teacher', NULL),
  ('HL-D2', 'designations', 'Teacher', NULL),
  ('HL-D3', 'designations', 'Lead Teacher', NULL),
  ('HL-D4', 'designations', 'Hifz Teacher', NULL),
  ('HL-D5', 'designations', 'Pre Hifz Teacher', NULL),
  ('HL-D6', 'designations', 'Co-Ordinator', NULL),
  ('HL-D7', 'designations', 'Accountant', NULL),
  ('HL-D8', 'designations', 'Officer', NULL),
  ('HL-D9', 'designations', 'Cleaner', NULL),
  ('HL-P1', 'departments', 'School Administration', 'Admin'),
  ('HL-P2', 'departments', 'Academic Department', 'Academic'),
  ('HL-P3', 'departments', 'Hifz Department', 'Academic'),
  ('HL-P4', 'departments', 'Human Resources & Administration', 'Admin'),
  ('HL-P5', 'departments', 'Finance & Parent Relations', 'Admin'),
  ('HL-P6', 'departments', 'Support Services', 'Support Staff')
ON CONFLICT DO NOTHING;
