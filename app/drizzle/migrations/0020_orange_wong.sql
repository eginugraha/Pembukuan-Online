CREATE TABLE "employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"position" text NOT NULL,
	"join_date" date NOT NULL,
	"end_date" date,
	"base_salary" numeric(18, 2) NOT NULL,
	"allowance" numeric(18, 2) DEFAULT '0' NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employees_end_after_join_ck" CHECK ("employees"."end_date" IS NULL OR "employees"."end_date" >= "employees"."join_date"),
	CONSTRAINT "employees_amounts_ck" CHECK ("employees"."base_salary" >= 0 AND "employees"."allowance" >= 0)
);
--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "employees_company_idx" ON "employees" USING btree ("company_id");