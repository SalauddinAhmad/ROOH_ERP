-- Fee discount requests saved before they were marked restricted are closed to HR and other staff.
UPDATE "wf_requests" SET "confidentiality" = 'restricted_finance'
WHERE "type" = 'discount' AND "confidentiality" = 'normal';
