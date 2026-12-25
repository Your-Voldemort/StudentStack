CREATE TABLE "deadline_observations" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"resource_id" integer,
	"url" text NOT NULL,
	"previous_text" text NOT NULL,
	"current_text" text NOT NULL,
	"parsed_date" text NOT NULL,
	"states_time" boolean NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "deadline_observations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "deadline_watch_sources" (
	"slug" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"baseline_text" text,
	"baseline_at" timestamp with time zone,
	"last_checked_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"last_outcome" text,
	"last_problem" text,
	"last_problem_text" text
);
--> statement-breakpoint
ALTER TABLE "deadline_watch_sources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "deadline_observations" ADD CONSTRAINT "deadline_observations_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "deadline_observations_pending_idx" ON "deadline_observations" USING btree ("slug","current_text") WHERE status = 'pending';