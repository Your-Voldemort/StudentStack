import Link from "next/link";
import { desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { verifyAdmin } from "@/lib/admin/auth";

const PAGE_SIZE = 20;

export default async function FeedbackInbox({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await verifyAdmin();
  const params = await searchParams;
  const parsed = Number(params.page ?? 1);
  const page = Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 100000 ? parsed : 1;
  const messages = await db.select().from(schema.feedback)
    .orderBy(desc(schema.feedback.createdAt), desc(schema.feedback.id))
    .limit(PAGE_SIZE + 1).offset((page - 1) * PAGE_SIZE);
  const hasNext = messages.length > PAGE_SIZE;

  return (
    <section>
      <h1 className="mb-6 text-2xl font-bold">Feedback inbox</h1>
      {messages.length === 0 && <p>No feedback on this page.</p>}
      <div className="space-y-4">
        {messages.slice(0, PAGE_SIZE).map((item) => (
          <article key={item.id} className="rounded-lg border border-border p-4">
            <h2 className="font-semibold">{item.subject}</h2>
            <p className="text-sm text-muted-foreground">{item.category} · {item.createdAt.toISOString()}</p>
            <p className="mt-2 break-words">{item.name} · {item.email}{item.phone ? ` · ${item.phone}` : ""}</p>
            <p className="mt-3 whitespace-pre-wrap break-words">{item.message}</p>
          </article>
        ))}
      </div>
      <nav aria-label="Feedback pages" className="mt-6 flex gap-4">
        {page > 1 && <Link href={`/admin/feedback?page=${page - 1}`}>Previous</Link>}
        <span>Page {page}</span>
        {hasNext && <Link href={`/admin/feedback?page=${page + 1}`}>Next</Link>}
      </nav>
    </section>
  );
}
