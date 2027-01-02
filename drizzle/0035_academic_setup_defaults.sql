-- The default classes, subjects and periods the screens have always started with (academic-store.ts),
-- so that pages and results are not empty after the move to the server. Safe to run twice.
INSERT INTO "academic_sections" ("id", "session", "campus", "school_type", "class_name", "section", "class_order", "approved")
SELECT 'CS-' || c.name || '-' || s.section, '2026-2027', 'Campus-1',
  CASE WHEN c.name IN ('PG', 'Nursery', 'KG') THEN 'Early Years' ELSE 'Primary School' END,
  c.name, s.section, c.ord, true
FROM (VALUES ('PG', 1), ('Nursery', 2), ('KG', 3), ('Grade 1', 4), ('Grade 2', 5), ('Grade 3', 6), ('Grade 4', 7), ('Grade 5', 8)) AS c(name, ord)
CROSS JOIN (VALUES ('A'), ('B')) AS s(section)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Subjects for those classes, and for any higher class that already has active students.
INSERT INTO "academic_subjects" ("id", "session", "class_name", "name", "exam_eligible", "approved")
SELECT 'SB-' || c.name || '-' || s.idx, '2026-2027', c.name, s.subject, s.subject <> 'Art & Craft', true
FROM (
  SELECT name FROM (VALUES ('PG'), ('Nursery'), ('KG'), ('Grade 1'), ('Grade 2'), ('Grade 3'), ('Grade 4'), ('Grade 5')) AS base(name)
  UNION
  SELECT "class_name" FROM "students"
  WHERE lower("status") = 'active' AND "class_name" IN ('Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10')
) AS c
JOIN (VALUES
  ('Early Years', 0, 'English'), ('Early Years', 1, 'Mathematics'), ('Early Years', 2, 'Bangla'),
  ('Early Years', 3, 'Quran & Arabic'), ('Early Years', 4, 'Art & Craft'),
  ('Primary School', 0, 'English'), ('Primary School', 1, 'Mathematics'), ('Primary School', 2, 'Science'),
  ('Primary School', 3, 'Bangla'), ('Primary School', 4, 'Quran & Arabic'),
  ('Primary School', 5, 'Islamic Studies'), ('Primary School', 6, 'ICT')
) AS s(school_type, idx, subject)
  ON s.school_type = CASE WHEN c.name IN ('PG', 'Nursery', 'KG') THEN 'Early Years' ELSE 'Primary School' END
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "academic_periods" ("period_no", "start_time", "end_time") VALUES
  (1, '08:00', '08:45'), (2, '08:45', '09:30'), (3, '09:45', '10:30'),
  (4, '10:30', '11:15'), (5, '11:30', '12:15'), (6, '12:15', '13:00')
ON CONFLICT DO NOTHING;
