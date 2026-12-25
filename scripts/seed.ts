// Idempotent: upserts categories/resources from offers.json, plus
// student_resources.json when present and the curated flagship
// opportunities (issue #79).
// Re-run any time the raw data source changes: `pnpm db:seed`.
//
// Unlike the old delete-everything approach, re-seeding never wipes rows:
// existing records are matched by slug and only their normalized fields are
// refreshed. The admin-editable columns (verificationNeeded,
// creditCardRequired, duration) are backfilled only where currently NULL so
// manual /admin corrections survive a re-seed, and status is left untouched
// so link-health verdicts (broken/expired) are preserved. verificationDetails
// and checkoutConstraints are never changed on an existing row. The rules are in seed-rows.ts.
import { sql } from "drizzle-orm";
import { db, schema } from "../src/db";
import { normalizeAll } from "./normalize-data";
import { RESOURCE_CONFLICT_SET, toResourceRow } from "./seed-rows";

async function main() {
  const { categories, resources, report } = normalizeAll(process.cwd());
  console.log(`Dataset: ${JSON.stringify(report)}`);

  await db.insert(schema.categories).values(categories).onConflictDoUpdate({
    target: schema.categories.slug,
    set: {
      name: sql`excluded."name"`,
      icon: sql`excluded."icon"`,
      sortOrder: sql`excluded."sort_order"`,
    },
  });

  const existingCategories = await db
    .select({ id: schema.categories.id, slug: schema.categories.slug })
    .from(schema.categories);
  const categoryIdBySlug = new Map(
    existingCategories.map((c) => [c.slug, c.id]),
  );

  const now = new Date();
  const resourceRows = resources.map((r) => {
    const categoryId = categoryIdBySlug.get(r.categorySlug);
    if (!categoryId) throw new Error(`unknown category slug ${r.categorySlug}`);
    return toResourceRow(r, categoryId, now);
  });

  await db.insert(schema.resources).values(resourceRows).onConflictDoUpdate({
    target: schema.resources.slug,
    set: RESOURCE_CONFLICT_SET,
  });

  console.log(`Seeded ${categories.length} categories and ${resources.length} resources.`);
  process.exit(0);
}

main();
