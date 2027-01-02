-- Earlier server promotions moved the class and section columns but not the student record (profile),
-- which is what the screens read. Bring the record up to the student's latest promotion. A student
-- whose columns no longer match that promotion was changed afterwards and is left alone.
UPDATE "students" AS s
SET "profile" = s."profile"
  || jsonb_build_object('className', s."class_name", 'section', s."section", 'session', p."to_session")
FROM (
  SELECT DISTINCT ON ("student_id") "student_id", "to_session", "to_class", "to_section"
  FROM "exam_promotions"
  ORDER BY "student_id", "to_session" DESC
) AS p
WHERE s."student_id" = p."student_id"
  AND s."class_name" = p."to_class"
  AND s."section" = p."to_section"
  AND s."profile" <> '{}'::jsonb
  AND coalesce(s."profile"->>'session', '') < p."to_session";
