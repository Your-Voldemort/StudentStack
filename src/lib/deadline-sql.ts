import { sql, type SQL } from "drizzle-orm";
import { schema } from "@/db";

const { deadline, deadlineDetails } = schema.resources;

/**
 * SQL twin of !isPastDeadline() in deadlines.ts (issue #142): a confirmed time
 * closes at its instant, anything else once its date has ended in UTC-12.
 */
export function deadlineStillOpen(now: Date): SQL {
  // The column is a UTC timestamp without a zone, so drop the "Z" as well.
  const at = sql`${now.toISOString().slice(0, -1)}::timestamp`;
  return sql`(case when ${deadlineDetails}->>'precision' = 'time' then ${deadline} else date_trunc('day', ${deadline}) + interval '36 hours' end) > ${at}`;
}
