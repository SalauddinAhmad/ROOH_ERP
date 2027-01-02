CREATE TABLE "transport_riders" (
	"id" text PRIMARY KEY NOT NULL,
	"route_id" text NOT NULL,
	"student_id" text,
	"employee_id" text,
	"checkpoint" text DEFAULT '' NOT NULL,
	"since" date NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_by" text,
	"by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transport_riders_person_ck" CHECK (("transport_riders"."student_id" is null) <> ("transport_riders"."employee_id" is null))
);
--> statement-breakpoint
CREATE TABLE "transport_routes" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"start_address" text NOT NULL,
	"end_address" text NOT NULL,
	"pickup_time" text NOT NULL,
	"drop_time" text NOT NULL,
	"supervisor_id" text,
	"checkpoints" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"capacity" integer NOT NULL,
	"archived_at" timestamp with time zone,
	"archived_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transport_routes_capacity_ck" CHECK ("transport_routes"."capacity" > 0)
);
--> statement-breakpoint
ALTER TABLE "transport_riders" ADD CONSTRAINT "transport_riders_route_id_transport_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."transport_routes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_riders" ADD CONSTRAINT "transport_riders_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_riders" ADD CONSTRAINT "transport_riders_employee_id_employees_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_riders" ADD CONSTRAINT "transport_riders_ended_by_employees_employee_id_fk" FOREIGN KEY ("ended_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_riders" ADD CONSTRAINT "transport_riders_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_routes" ADD CONSTRAINT "transport_routes_supervisor_id_employees_employee_id_fk" FOREIGN KEY ("supervisor_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "transport_riders_student_uq" ON "transport_riders" USING btree ("student_id") WHERE "transport_riders"."ended_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "transport_riders_employee_uq" ON "transport_riders" USING btree ("employee_id") WHERE "transport_riders"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "transport_riders_route_idx" ON "transport_riders" USING btree ("route_id");--> statement-breakpoint
CREATE UNIQUE INDEX "transport_routes_name_uq" ON "transport_routes" USING btree (lower("name")) WHERE "transport_routes"."archived_at" is null;