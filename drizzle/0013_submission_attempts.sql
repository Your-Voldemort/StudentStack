CREATE TABLE "submission_attempts" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"attempts" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "submission_attempts" ENABLE ROW LEVEL SECURITY;