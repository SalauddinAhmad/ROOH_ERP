-- Term marks and behaviour keep the class and section of the time they were recorded.
-- Fills only rows that have none, from the best evidence available, in this order:
-- 1. the audit entry written in the same transaction as the row (it names the class and section);
-- 2. the class the student was promoted FROM, for the first promotion made after the row;
-- 3. the student's current class, when no promotion has happened since.
UPDATE "exam_marks" AS r
SET "class_name" = split_part(a."entity_id", '|', 2), "section" = split_part(a."entity_id", '|', 3)
FROM "audit_log" AS a
WHERE r."class_name" IS NULL
  AND a."action" = 'exam_marks.saved'
  AND a."at" = r."created_at"
  AND split_part(a."entity_id", '|', 1) = r."term"
  AND split_part(a."entity_id", '|', 4) = r."subject"
  AND split_part(a."entity_id", '|', 2) <> '';--> statement-breakpoint
UPDATE "exam_marks" AS r
SET "class_name" = p."from_class", "section" = NULLIF(p."from_section", '')
FROM (
  SELECT DISTINCT ON (x."id") x."id" AS "row_id", pr."from_class", pr."from_section"
  FROM "exam_marks" AS x
  JOIN "exam_promotions" AS pr ON pr."student_id" = x."student_id" AND pr."created_at" > x."created_at"
  WHERE x."class_name" IS NULL AND pr."from_class" <> ''
  ORDER BY x."id", pr."created_at"
) AS p
WHERE r."id" = p."row_id";--> statement-breakpoint
UPDATE "exam_marks" AS r
SET "class_name" = s."class_name", "section" = s."section"
FROM "students" AS s
WHERE r."class_name" IS NULL AND s."student_id" = r."student_id";--> statement-breakpoint
UPDATE "student_behaviour" AS r
SET "class_name" = split_part(a."entity_id", '|', 2), "section" = split_part(a."entity_id", '|', 3)
FROM "audit_log" AS a
WHERE r."class_name" IS NULL
  AND a."action" = 'student_behaviour.saved'
  AND a."at" = r."created_at"
  AND split_part(a."entity_id", '|', 1) = r."term"
  AND split_part(a."entity_id", '|', 2) <> '';--> statement-breakpoint
UPDATE "student_behaviour" AS r
SET "class_name" = p."from_class", "section" = NULLIF(p."from_section", '')
FROM (
  SELECT DISTINCT ON (x."id") x."id" AS "row_id", pr."from_class", pr."from_section"
  FROM "student_behaviour" AS x
  JOIN "exam_promotions" AS pr ON pr."student_id" = x."student_id" AND pr."created_at" > x."created_at"
  WHERE x."class_name" IS NULL AND pr."from_class" <> ''
  ORDER BY x."id", pr."created_at"
) AS p
WHERE r."id" = p."row_id";--> statement-breakpoint
UPDATE "student_behaviour" AS r
SET "class_name" = s."class_name", "section" = s."section"
FROM "students" AS s
WHERE r."class_name" IS NULL AND s."student_id" = r."student_id";
