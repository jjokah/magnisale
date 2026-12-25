import { and, asc, count, desc, eq, gte, lt } from "drizzle-orm";
import { profileSections, profileSuggestions, websiteImports, withCompany, type Db, type Tx } from "@magnisale/db";
import { getField, type Source } from "../fields.js";
import {
  parseFieldValue,
  type CollectionItem,
  type CollectionItemInput,
  type ItemValues,
  type SectionData,
} from "../values.js";
import type { SuggestionView, WebsiteFailure, WebsiteImportStatus, WebsiteView } from "../website.js";
import { writeFieldInTx } from "./store.js";

/** Each reading costs money, so a company gets a few a day. */
export const IMPORTS_PER_DAY = 5;
/** Longer than the job can take, so a worker that died cannot block the owner. */
const STALE_MS = 15 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

async function closeStale(tx: Tx, companyId: string): Promise<void> {
  await tx
    .update(websiteImports)
    .set({ status: "failed", failure: "unfinished", active: false })
    .where(
      and(
        eq(websiteImports.companyId, companyId),
        eq(websiteImports.active, true),
        lt(websiteImports.createdAt, new Date(Date.now() - STALE_MS)),
      ),
    );
}

export type StartResult = { ok: true; importId: string } | { ok: false; reason: "busy" | "limit" };

/** Records the request and the owner's agreement. The caller queues the job. */
export async function startWebsiteImport(
  db: Db,
  companyId: string,
  { url, provider, consentVersion }: { url: string; provider: string; consentVersion: string },
): Promise<StartResult> {
  return withCompany(db, companyId, async (tx) => {
    await closeStale(tx, companyId);
    const [recent] = await tx
      .select({ total: count() })
      .from(websiteImports)
      .where(and(eq(websiteImports.companyId, companyId), gte(websiteImports.createdAt, new Date(Date.now() - DAY_MS))));
    if ((recent?.total ?? 0) >= IMPORTS_PER_DAY) return { ok: false, reason: "limit" };
    // A unique index allows one active import per company, even for two requests at once.
    const [row] = await tx
      .insert(websiteImports)
      .values({ companyId, url, provider, consentVersion })
      .onConflictDoNothing()
      .returning({ id: websiteImports.id });
    return row ? { ok: true, importId: row.id } : { ok: false, reason: "busy" };
  });
}

/** For when the job could not be queued. */
export async function failWebsiteImport(db: Db, companyId: string, importId: string): Promise<void> {
  await withCompany(db, companyId, (tx) =>
    tx
      .update(websiteImports)
      .set({ status: "failed", failure: "unfinished", active: false })
      .where(and(eq(websiteImports.companyId, companyId), eq(websiteImports.id, importId))),
  );
}

export async function readSuggestionsInTx(tx: Tx, companyId: string): Promise<SuggestionView[]> {
  const rows = await tx
    .select()
    .from(profileSuggestions)
    .where(eq(profileSuggestions.companyId, companyId))
    .orderBy(asc(profileSuggestions.position));
  return rows.map((row) => ({
    id: row.id,
    path: row.path,
    value: row.value as SuggestionView["value"],
    source: { label: row.sourceLabel, url: row.sourceUrl, at: row.createdAt.toISOString() },
  }));
}

export async function readWebsiteView(db: Db, companyId: string): Promise<Omit<WebsiteView, "provider">> {
  return withCompany(db, companyId, async (tx) => {
    await closeStale(tx, companyId);
    const [latest] = await tx
      .select()
      .from(websiteImports)
      .where(eq(websiteImports.companyId, companyId))
      .orderBy(desc(websiteImports.createdAt))
      .limit(1);
    return {
      latest: latest
        ? {
            id: latest.id,
            url: latest.url,
            status: latest.status as WebsiteImportStatus,
            failure: latest.failure as WebsiteFailure | null,
            createdAt: latest.createdAt.toISOString(),
          }
        : null,
      suggestions: await readSuggestionsInTx(tx, companyId),
    };
  });
}

export type AcceptResult =
  | { ok: true; path: string; data: SectionData; key: string; updatedAt: string }
  | { ok: false; reason: "missing" }
  | { ok: false; reason: "invalid"; message: string };

/**
 * Saves one suggestion to the profile and removes it. A collection entry joins
 * the list, or fills in the entry of the same name. Any other value replaces
 * the current one, which the page shows beside it.
 */
export async function acceptSuggestion(db: Db, companyId: string, id: string): Promise<AcceptResult> {
  return withCompany(db, companyId, async (tx) => {
    const mine = and(eq(profileSuggestions.companyId, companyId), eq(profileSuggestions.id, id));
    const [row] = await tx.select().from(profileSuggestions).where(mine).for("update");
    const def = row && getField(row.path);
    if (!row || !def) return { ok: false, reason: "missing" };

    let input: unknown = row.value;
    if (def.kind === "collection") {
      const [section] = await tx
        .select({ data: profileSections.data })
        .from(profileSections)
        .where(and(eq(profileSections.companyId, companyId), eq(profileSections.section, def.section)))
        .for("update");
      const saved = ((section?.data as SectionData | undefined)?.[def.key]?.value ?? []) as CollectionItem[];
      const values = row.value as ItemValues;
      const name = (item: ItemValues) => String(item[def.titleField]).trim().toLowerCase();
      const items: CollectionItemInput[] = saved.map((item) => ({ id: item.id, values: item.values }));
      const match = items.find((item) => name(item.values) === name(values));
      if (match) match.values = { ...match.values, ...values };
      else items.push({ values });
      input = items;
    }

    // Checked again, because the field registry may have changed since.
    const parsed = parseFieldValue(def, input);
    if (!parsed.ok) return { ok: false, reason: "invalid", message: parsed.message };
    const source: Source = { kind: "website", label: row.sourceLabel, at: row.createdAt.toISOString() };
    const { data, updatedAt } = await writeFieldInTx(tx, companyId, def, parsed.value, source);
    await tx.delete(profileSuggestions).where(mine);
    return { ok: true, path: def.path, key: def.key, data, updatedAt };
  });
}

/** False when it was already handled, for example in another tab. */
export async function rejectSuggestion(db: Db, companyId: string, id: string): Promise<boolean> {
  const rows = await withCompany(db, companyId, (tx) =>
    tx
      .delete(profileSuggestions)
      .where(and(eq(profileSuggestions.companyId, companyId), eq(profileSuggestions.id, id)))
      .returning({ id: profileSuggestions.id }),
  );
  return rows.length > 0;
}
