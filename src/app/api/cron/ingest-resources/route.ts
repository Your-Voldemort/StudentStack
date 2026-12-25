import { runDeadlineWatch } from "@/lib/deadline-watch/run";
import { getAllResources } from "@/lib/resources";
import { getSources } from "@/lib/ingestion/sources";
import { runIngestion } from "@/lib/ingestion/run-ingestion";
import {
  getExistingCandidateKeys,
  getPendingCandidateUrlKeys,
  getSourceStates,
  saveCronIngestion,
} from "@/lib/ingestion/queries";

export const maxDuration = 270;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  // Issue #143 shares this schedule instead of adding a cron entry, since hosting
  // plans limit how many there can be. Neither job can stop the other.
  const [ingestion, deadlineWatch] = await Promise.allSettled([ingest(), runDeadlineWatch()]);
  if (deadlineWatch.status === "rejected") console.error("deadline-watch run failed.");
  if (ingestion.status === "rejected") throw ingestion.reason;
  return Response.json({
    ...ingestion.value,
    deadlineWatch: deadlineWatch.status === "fulfilled" ? deadlineWatch.value : null,
  });
}

async function ingest() {
  const [resources, alreadySeenKeys, states, pendingUrlKeys] = await Promise.all([
    getAllResources(),
    getExistingCandidateKeys(),
    getSourceStates(),
    getPendingCandidateUrlKeys(),
  ]);
  const previousVersions = new Map(states.map((s) => [s.name, s.lastVersion]));
  const sources = getSources().filter((source) => !previousVersions.get(source.name)?.startsWith("actions:"));
  const { toInsert, summary } = await runIngestion(sources, resources, alreadySeenKeys, {
    previousVersions,
    pendingUrlKeys,
  });
  const result = await saveCronIngestion(toInsert, summary);
  console.log("ingestion run:", result.sources);
  return result;
}
