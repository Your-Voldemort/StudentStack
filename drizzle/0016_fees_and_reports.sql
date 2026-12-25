CREATE TABLE "resource_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"resource_id" integer,
	"resource_slug" text NOT NULL,
	"resource_name" text NOT NULL,
	"kind" text NOT NULL,
	"notes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"report_count" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_reported_at" timestamp with time zone DEFAULT now() NOT NULL,
	"outcome" text,
	"decision_note" text,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "resource_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "application_fee" jsonb;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "submitter_fee_answer" text;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "hidden_reason" text;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "hidden_at" timestamp;--> statement-breakpoint
ALTER TABLE "resource_reports" ADD CONSTRAINT "resource_reports_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "resource_reports_open_idx" ON "resource_reports" USING btree ("resource_id","kind") WHERE outcome is null;