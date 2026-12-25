import pg from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Ai } from "@magnisale/agent-core";
import { companies, createDb } from "@magnisale/db";
import { TEST_DATABASE_URL, TEST_OWNER_DATABASE_URL, truncateAll } from "@magnisale/db/testing";
import { PageFetchError, type FetchPage } from "@magnisale/integrations";
import { runWebsiteImport } from "@magnisale/profiler/server/website";
import { createBoss, createSender, workJob } from "@magnisale/queue";

const owner = new pg.Pool({ connectionString: TEST_OWNER_DATABASE_URL });
const { db, pool } = createDb(TEST_DATABASE_URL);
const SECRET = "Confidential sentence from the page. ";
const logs: string[] = [];
const log = { info: (m: string) => logs.push(m), warn: (m: string) => logs.push(m) };
const fetchPage: FetchPage = async (url) => ({ url, html: `<p>${SECRET.repeat(10)}</p>` });

const provider = "Example";
const answer = {
  text: [{ path: "story.mission", value: "Feed Lagos well.", page: 1 }],
  lists: [], locations: [], links: [],
  entries: { "offerings.items": [], "team.people": [], "proof.caseStudies": [], "aiContext.faqs": [] },
};
const ai: Ai = { extract: async ({ schema }) => schema.parse(answer) };

let companyId: string;
let importId: string;
const importRow = async () => (await owner.query("select status, failure, active from website_imports where id = $1", [importId])).rows[0];
const suggestions = async () => (await owner.query("select path, value, source_label from profile_suggestions")).rows;
const addImport = async () =>
  (await owner.query("insert into website_imports (company_id, url, consent_version, provider) values ($1, 'https://www.acme.ng', 'v', 'Example') returning id", [companyId])).rows[0].id;

beforeEach(async () => {
  await truncateAll(owner);
  logs.length = 0;
  const [company] = await db.insert(companies).values({ name: "Acme", slug: "acme" }).returning({ id: companies.id });
  companyId = company!.id;
  importId = await addImport();
});
afterAll(async () => {
  await truncateAll(owner);
  await Promise.all([owner.end(), pool.end()]);
});

describe("website import", () => {
  it("runs through the real queue and leaves suggestions, but no page text", async () => {
    const boss = createBoss(TEST_DATABASE_URL, "worker");
    boss.on("error", () => undefined);
    await boss.start();
    const sender = createSender(TEST_DATABASE_URL, () => undefined);
    try {
      const done = new Promise<void>((resolve, reject) => {
        void workJob(boss, "profiler.read-website", (ids) => runWebsiteImport({ db, ai, provider, fetchPage, log }, ids).then(resolve, reject));
      });
      await sender.send("profiler.read-website", { companyId, importId });
      await done;
    } finally {
      await sender.stop();
      await boss.stop({ graceful: false });
    }
    expect(await importRow()).toEqual({ status: "ready", failure: null, active: false });
    expect(await suggestions()).toEqual([{ path: "story.mission", value: "Feed Lagos well.", source_label: "acme.ng" }]);

    const { rows } = await owner.query(
      `select (select json_agg(j) from pgboss.job j)::text || (select json_agg(w) from website_imports w)::text ||
              (select json_agg(s) from profile_suggestions s)::text as everything`,
    );
    expect(rows[0].everything).toContain(importId);
    expect(rows[0].everything + logs.join()).not.toContain("Confidential");
  });

  it("replaces the suggestions of an earlier reading", async () => {
    await runWebsiteImport({ db, ai, provider, fetchPage, log }, { companyId, importId });
    importId = await addImport();
    await runWebsiteImport({ db, ai, provider, fetchPage, log }, { companyId, importId });
    expect(await suggestions()).toHaveLength(1);
  });

  it("records a failure in plain terms, without throwing or logging content", async () => {
    const blocked: FetchPage = async () => {
      throw new PageFetchError("blocked");
    };
    await runWebsiteImport({ db, ai, provider, fetchPage: blocked, log }, { companyId, importId });
    expect(await importRow()).toEqual({ status: "failed", failure: "unreachable", active: false });

    importId = await addImport();
    const broken: Ai = { extract: async () => { throw new Error(SECRET); } };
    await runWebsiteImport({ db, ai: broken, provider, fetchPage, log }, { companyId, importId });
    expect(await importRow()).toEqual({ status: "failed", failure: "unfinished", active: false });
    expect(logs.join()).not.toContain("Confidential");
  });

  it("does nothing for an import that ended, or one named with another company", async () => {
    let calls = 0;
    const counting: FetchPage = async (url) => { calls++; return fetchPage(url); };
    const [other] = await db.insert(companies).values({ name: "Beta", slug: "beta" }).returning({ id: companies.id });
    await runWebsiteImport({ db, ai, provider, fetchPage: counting, log }, { companyId: other!.id, importId });
    expect(await importRow()).toMatchObject({ status: "queued" });
    await owner.query("update website_imports set status = 'failed', active = false");
    await runWebsiteImport({ db, ai, provider, fetchPage: counting, log }, { companyId, importId });
    expect(calls).toBe(0);
  });

  it("sends nothing to a provider the owner did not agree to", async () => {
    let calls = 0;
    const counting: Ai = { extract: async ({ schema }) => { calls++; return schema.parse(answer); } };
    await runWebsiteImport({ db, ai: counting, provider: "Another", fetchPage, log }, { companyId, importId });
    expect(await importRow()).toMatchObject({ status: "failed" });
    expect(calls).toBe(0);
  });

  it("discards the result if the import was closed while it ran", async () => {
    const slow: Ai = {
      extract: async ({ schema }) => {
        await owner.query("update website_imports set status = 'failed', active = false");
        return schema.parse(answer);
      },
    };
    await runWebsiteImport({ db, ai: slow, provider, fetchPage, log }, { companyId, importId });
    expect(await suggestions()).toEqual([]);
  });
});
