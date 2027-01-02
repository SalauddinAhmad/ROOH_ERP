-- The browser app has always used the branch BR-1 and the building BL-1, and sold_forms.branch_id
-- references branches. Create them so a fresh database accepts those records. Existing rows are kept.
INSERT INTO "branches" ("id", "name", "address")
VALUES ('BR-1', 'Main Campus', 'House 35, Road 05, Sector 13, Uttara, Dhaka')
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "branch_buildings" ("id", "branch_id", "name")
VALUES ('BL-1', 'BR-1', 'Main Building')
ON CONFLICT ("id") DO NOTHING;
