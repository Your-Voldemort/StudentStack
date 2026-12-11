import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { verifyAdmin } from "@/lib/admin/auth";
import { updateFeedbackStatus } from "./actions";

const PAGE_SIZE = 20;
const sections = [
  { value: "inbox", label: "Inbox" },
  { value: "resolved", label: "Resolved" },
  { value: "later", label: "For later" },
  { value: "deleted", label: "Deleted" },
] as const;

export default async function FeedbackInbox({ searchParams }: { searchParams: Promise<{ page?: string; section?: string }> }) {
  await verifyAdmin();
  const params = await searchParams;
  const section = sections.find((item) => item.value === params.section) ?? sections[0];
  const parsed = Number(params.page ?? 1);
  const page = Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 100000 ? parsed : 1;
  const messages = await db.select().from(schema.feedback)
    .where(eq(schema.feedback.status, section.value))
    .orderBy(desc(schema.feedback.createdAt), desc(schema.feedback.id))
    .limit(PAGE_SIZE + 1).offset((page - 1) * PAGE_SIZE);
  const hasNext = messages.length > PAGE_SIZE;

  return (
    <section>
      <h1 className="mb-6 text-2xl font-bold">Feedback inbox</h1>
      <nav aria-label="Feedback sections" className="border-line mb-6 flex flex-wrap gap-x-6 gap-y-3 border-b text-sm">
        {sections.map((item) => (
          <Link key={item.value} href={`/admin/feedback?section=${item.value}`}
            aria-current={section.value === item.value ? "page" : undefined}
            className={`-mb-px border-b-2 pb-3 font-medium ${section.value === item.value ? "border-foreground text-foreground" : "text-muted-foreground border-transparent hover:text-foreground"}`}>
            {item.label}
          </Link>
        ))}
      </nav>
      {messages.length === 0 && <p className="text-muted-foreground py-6 text-sm">No feedback in {section.label.toLowerCase()} on this page.</p>}
      <div className="space-y-4">
        {messages.slice(0, PAGE_SIZE).map((item) => (
          <details key={item.id} className="border-line rounded-lg border">
            <summary className="cursor-pointer px-4 py-4 focus-visible:outline-2 focus-visible:outline-offset-2">
              <span className="font-semibold">{item.subject}</span>
              <span className="text-muted-foreground mt-1 block text-sm">{item.category} · {item.createdAt.toISOString()}</span>
            </summary>
            <div className="border-line border-t px-4 py-4">
              <p className="break-words text-sm">{item.name} · {item.email}{item.phone ? ` · ${item.phone}` : ""}</p>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm">{item.message}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                {sections.filter((target) => target.value !== section.value).map((target) => (
                  <form key={target.value} action={updateFeedbackStatus.bind(null, item.id, target.value)}>
                    <button type="submit" className="border-line hover:bg-muted/50 rounded-md border px-3 py-2 text-sm font-medium">
                      {target.value === "inbox" ? "Restore to inbox" : target.value === "resolved" ? "Mark resolved" : target.value === "later" ? "Save for later" : "Delete"}
                    </button>
                  </form>
                ))}
              </div>
            </div>
          </details>
        ))}
      </div>
      <nav aria-label="Feedback pages" className="mt-6 flex gap-4">
        {page > 1 && <Link href={`/admin/feedback?section=${section.value}&page=${page - 1}`}>Previous</Link>}
        <span>Page {page}</span>
        {hasNext && <Link href={`/admin/feedback?section=${section.value}&page=${page + 1}`}>Next</Link>}
      </nav>
    </section>
  );
}
