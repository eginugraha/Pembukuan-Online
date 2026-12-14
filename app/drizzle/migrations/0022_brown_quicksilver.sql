CREATE TYPE "public"."paklaring_kind" AS ENUM('RESIGN', 'CONTRACT_END', 'LAYOFF', 'MISCONDUCT', 'RETIREMENT', 'ILLNESS', 'DECEASED');--> statement-breakpoint
CREATE TABLE "paklaring" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"letter_no" varchar(50) NOT NULL,
	"kind" "paklaring_kind" NOT NULL,
	"issue_date" date NOT NULL,
	"city" text NOT NULL,
	"reason" text,
	"handover" jsonb NOT NULL,
	"honorific" varchar(4),
	"recipient_name" text,
	"recipient_relation" text,
	"recipient_phone" varchar(30),
	"employee_name" text NOT NULL,
	"employee_no" varchar(50) NOT NULL,
	"employee_position" text NOT NULL,
	"employee_email" text NOT NULL,
	"join_date" date NOT NULL,
	"end_date" date NOT NULL,
	"last_signer_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "paklaring_employee_uq" UNIQUE("employee_id")
);
--> statement-breakpoint
ALTER TABLE "paklaring" ADD CONSTRAINT "paklaring_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paklaring" ADD CONSTRAINT "paklaring_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paklaring" ADD CONSTRAINT "paklaring_last_signer_id_company_signers_id_fk" FOREIGN KEY ("last_signer_id") REFERENCES "public"."company_signers"("id") ON DELETE set null ON UPDATE no action;