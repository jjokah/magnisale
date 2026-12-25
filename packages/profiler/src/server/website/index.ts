import { and, eq } from "drizzle-orm";
import type { Ai } from "@magnisale/agent-core";
import { profileSuggestions, websiteImports, withCompany, type Db } from "@magnisale/db";
import { PageFetchError, type FetchPage } from "@magnisale/integrations";
import type { WebsiteFailure } from "../../website.js";
import { extractFields, type SitePage } from "./extract.js";
import { choosePages, readHtml, siteOf } from "./page.js";

export const MAX_PAGES = 6;
const PAGE_CHARS = 12_000;
/** Below this there is nothing to work with, as on sites drawn entirely by scripts. */
const MIN_CHARS = 200;

export interface WebsiteReaderDeps {
  db: Db;
  ai: Ai;
  /** The name of the provider behind `ai`, as owners are told it. */
  provider: string;
  fetchPage: FetchPage;
  log: { info(message: string): void; warn(message: string): void };
}

class ReadFailure extends Error {
  constructor(readonly failure: WebsiteFailure) {
    super(failure);
  }
}

/** Reads the first page and the most useful pages it links to. The text stays in memory. */
export async function readSite(fetchPage: FetchPage, url: string): Promise<SitePage[]> {
  const home = await fetchPage(url).catch((error: unknown) => {
    throw error instanceof PageFetchError ? new ReadFailure("unreachable") : error;
  });
  const site = siteOf(home.url);
  const first = readHtml(home.html, home.url);
  const others = await Promise.all(
    choosePages(home.url, first.links, MAX_PAGES - 1).map(async (address) => {
      try {
        const { url: finalUrl, html } = await fetchPage(address);
        // A link that redirects away is no longer the company's own page.
        return siteOf(finalUrl) === site ? { url: finalUrl, ...readHtml(html, finalUrl) } : null;
      } catch {
        return null;
      }
    }),
  );
  const pages = [{ url: home.url, ...first }, ...others.filter((p) => p !== null)]
    .filter((p, i, all) => all.findIndex((q) => q.url === p.url) === i)
    .map(({ url: address, title, text }) => ({ url: address, title: title.slice(0, 300), text: text.slice(0, PAGE_CHARS) }));
  if (pages.reduce((sum, p) => sum + p.text.length, 0) < MIN_CHARS) throw new ReadFailure("no-text");
  return pages;
}

/**
 * The background job. It never throws for a failed read: the owner sees the
 * reason and decides whether to try again, and no error carrying page text can
 * reach the queue's records.
 */
export async function runWebsiteImport(
  { db, ai, provider, fetchPage, log }: WebsiteReaderDeps,
  { companyId, importId }: { companyId: string; importId: string },
): Promise<void> {
  const mine = and(eq(websiteImports.id, importId), eq(websiteImports.companyId, companyId), eq(websiteImports.active, true));
  const [job] = await withCompany(db, companyId, (tx) =>
    tx.update(websiteImports).set({ status: "running" }).where(mine).returning({ url: websiteImports.url, provider: websiteImports.provider }),
  );
  // Finished, timed out, or deleted with its company.
  if (!job) return;

  try {
    // The provider changed while this waited. The owner agreed to the other one.
    if (job.provider !== provider) throw new ReadFailure("unfinished");
    const pages = await readSite(fetchPage, job.url);
    const found = await extractFields(ai, pages);
    await withCompany(db, companyId, async (tx) => {
      const [current] = await tx
        .update(websiteImports)
        .set({ status: "ready", active: false })
        .where(mine)
        .returning({ id: websiteImports.id });
      if (!current) return;
      // A new reading replaces whatever was left from the last one.
      await tx.delete(profileSuggestions).where(eq(profileSuggestions.companyId, companyId));
      if (found.length) {
        await tx.insert(profileSuggestions).values(
          found.map((s, position) => ({
            companyId,
            importId,
            position,
            path: s.path,
            value: s.value,
            sourceLabel: siteOf(s.pageUrl),
            sourceUrl: s.pageUrl,
          })),
        );
      }
    });
    log.info(`Website import ${importId} read ${pages.length} page(s) and found ${found.length} value(s).`);
  } catch (error) {
    const failure = error instanceof ReadFailure ? error.failure : "unfinished";
    // Names only. A database error's message can include the values it was given.
    const reason = error instanceof ReadFailure ? failure : error instanceof Error && error.name === "AiError" ? error.message : "unexpected error";
    log.warn(`Website import ${importId} failed: ${reason}`);
    await withCompany(db, companyId, (tx) =>
      tx.update(websiteImports).set({ status: "failed", failure, active: false }).where(mine),
    );
  }
}
