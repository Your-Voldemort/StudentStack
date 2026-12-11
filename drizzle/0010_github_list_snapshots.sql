CREATE TABLE "github_list_snapshots" (
	"name" text PRIMARY KEY NOT NULL,
	"sha" text NOT NULL,
	"etag" text,
	"source_updated_at" timestamp with time zone NOT NULL,
	"last_checked_at" timestamp with time zone NOT NULL,
	"listing_count" integer,
	"entries" jsonb
);
--> statement-breakpoint
ALTER TABLE "github_list_snapshots" ENABLE ROW LEVEL SECURITY;