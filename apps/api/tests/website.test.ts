import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { memberships } from "@magnisale/db";
import { PRIVACY_VERSION } from "@magnisale/validation";
import { type Browser, createTestApp, resetDb, signedUp, type TestApp } from "./helpers.js";

const READER = { WEBSITE_READER: "on", AI_PROVIDER: "mistral", AI_MODEL: "some-model" };
const mistral = { name: "Mistral AI", country: "France", handling: expect.stringContaining("30 days") };
let t: TestApp;

beforeAll(async () => {
  t = await createTestApp(READER);
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetDb(t);
});

const start = (browser: Browser, url = "acme.ng") => browser.post("/profile/website", { url, provider: "Mistral AI", agree: true });
const view = async (browser: Browser) => (await browser.get("/profile/website")).json();
const profile = async (browser: Browser) => (await browser.get("/profile")).json();

/** Stands in for the worker. */
async function suggest(items: [string, unknown][]): Promise<string[]> {
  const { rows: [job] } = await t.owner.query("update website_imports set status = 'ready', active = false returning id, company_id");
  const ids: string[] = [];
  for (const [path, value] of items) {
    const { rows } = await t.owner.query(
      `insert into profile_suggestions (company_id, import_id, position, path, value, source_label, source_url)
       values ($1, $2, $3, $4, $5, 'acme.ng', 'https://acme.ng/about') returning id`,
      [job.company_id, job.id, ids.length, path, JSON.stringify(value)],
    );
    ids.push(rows[0].id);
  }
  return ids;
}

describe("reading a website", () => {
  it("records the agreement and queues IDs only", async () => {
    const browser = await signedUp(t);
    expect(await view(browser)).toEqual({ provider: mistral, latest: null, suggestions: [] });
    expect((await start(browser)).status).toBe(202);
    const { latest } = await view(browser);
    expect(latest).toMatchObject({ url: "https://acme.ng", status: "queued", failure: null });
    const { rows } = await t.owner.query("select company_id, consent_version, provider from website_imports");
    expect(rows[0]).toMatchObject({ consent_version: PRIVACY_VERSION, provider: "Mistral AI" });
    expect(t.jobs).toEqual([{ name: "profiler.read-website", payload: { companyId: rows[0].company_id, importId: latest.id } }]);
  });

  it("needs agreement and a web address", async () => {
    const browser = await signedUp(t);
    expect((await browser.post("/profile/website", { url: "acme.ng", provider: "Mistral AI" })).status).toBe(422);
    expect((await start(browser, "file:///etc/passwd")).status).toBe(422);
    expect(t.jobs).toEqual([]);
  });

  it("runs one at a time and a few a day", async () => {
    const browser = await signedUp(t);
    const both = await Promise.all([start(browser), start(browser)]);
    expect(both.map((r) => r.status).sort()).toEqual([202, 409]);
    for (let i = 0; i < 4; i++) {
      await suggest([]);
      expect((await start(browser)).status).toBe(202);
    }
    await suggest([]);
    expect((await start(browser)).status).toBe(429);
    await t.owner.query("update website_imports set created_at = now() - interval '25 hours'");
    expect((await start(browser)).status).toBe(202);
  });

  it("gives up on a reading whose worker died", async () => {
    const browser = await signedUp(t);
    await start(browser);
    await t.owner.query("update website_imports set status = 'running', created_at = now() - interval '16 minutes'");
    expect((await view(browser)).latest).toMatchObject({ status: "failed", failure: "unfinished" });
    expect((await start(browser)).status).toBe(202);
  });

  it("does not leave a reading open when it could not be queued", async () => {
    const browser = await signedUp(t);
    const { jobs } = t.deps;
    t.deps.jobs = { ...jobs, send: async () => { throw new Error("down"); } };
    try {
      expect((await start(browser)).status).toBe(503);
    } finally {
      t.deps.jobs = jobs;
    }
    expect((await view(browser)).latest.status).toBe("failed");
  });

  it("asks again when the provider is not the one the owner saw", async () => {
    const browser = await signedUp(t);
    const response = await browser.post("/profile/website", { url: "acme.ng", provider: "OpenAI", agree: true });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ detail: expect.stringContaining("Mistral AI") });
    expect(t.jobs).toEqual([]);
  });

  it("tells anyone who the provider is, for the privacy notice", async () => {
    expect(await (await t.app.request("/api/v1/meta")).json()).toMatchObject({ aiProvider: mistral });
  });

  it.each([{}, { ...READER, WEBSITE_READER: "" }, { ...READER, AI_MODEL: "" }])("is off without a key, provider and model: %j", async (env) => {
    const off = await createTestApp(env);
    try {
      const browser = await signedUp(off);
      expect((await view(browser)).provider).toBeNull();
      expect((await start(browser)).status).toBe(503);
    } finally {
      await off.close();
    }
  });
});

describe("reviewing suggestions", () => {
  it("saves an accepted value with its website source and removes it", async () => {
    const browser = await signedUp(t);
    await start(browser);
    const [mission, about] = await suggest([["story.mission", "Feed Lagos well."], ["story.about", "We cook."]]);
    expect((await profile(browser)).sections.story).toEqual({});

    const accepted = await (await browser.post(`/profile/suggestions/${mission}/accept`)).json();
    expect(accepted.field).toMatchObject({ value: "Feed Lagos well.", source: { kind: "website", label: "acme.ng" } });
    expect((await browser.delete(`/profile/suggestions/${about}`)).status).toBe(200);
    expect((await profile(browser)).sections.story).toEqual({ mission: accepted.field });
    expect((await view(browser)).suggestions).toEqual([]);
    expect((await browser.post(`/profile/suggestions/${mission}/accept`)).status).toBe(404);
    expect((await browser.delete(`/profile/suggestions/${about}`)).status).toBe(404);
    expect((await browser.delete("/profile/suggestions/nope")).status).toBe(422);
  });

  it("adds entries one by one and fills in one of the same name", async () => {
    const browser = await signedUp(t);
    await browser.patch("/profile/fields", { path: "offerings.items", value: [{ values: { name: "Lunch", audience: "Offices" } }, { values: { name: "Snacks" } }] });
    const before = (await profile(browser)).sections.offerings.items.value;
    await start(browser);
    const ids = await suggest([["offerings.items", { name: "LUNCH", category: "Meals" }], ["offerings.items", { name: "Dinner" }]]);
    await Promise.all(ids.map((id) => browser.post(`/profile/suggestions/${id}/accept`)));
    const { value } = (await profile(browser)).sections.offerings.items;
    expect(value).toHaveLength(3);
    expect(value[0]).toMatchObject({ id: before[0].id, values: { name: "LUNCH", audience: "Offices", category: "Meals" }, source: { kind: "website" } });
    expect(value[1]).toEqual(before[1]);
    expect(value[2]).toMatchObject({ values: { name: "Dinner" }, source: { kind: "website" } });
  });

  it("keeps a suggestion that no longer passes the profile's rules", async () => {
    const browser = await signedUp(t);
    await start(browser);
    const [id] = await suggest([["contact.website", "javascript:alert(1)"]]);
    expect((await browser.post(`/profile/suggestions/${id}/accept`)).status).toBe(422);
    expect((await view(browser)).suggestions).toHaveLength(1);
  });

  it("belongs to the owner of one company", async () => {
    const a = await signedUp(t, "a@example.com", "Alpha");
    const b = await signedUp(t, "b@example.com", "Beta");
    await start(a);
    const [id] = await suggest([["story.mission", "Alpha's mission"]]);
    expect(await view(b)).toEqual({ provider: mistral, latest: null, suggestions: [] });
    expect((await b.post(`/profile/suggestions/${id}/accept`)).status).toBe(404);
    expect((await b.delete(`/profile/suggestions/${id}`)).status).toBe(404);
    expect((await view(a)).suggestions).toHaveLength(1);

    await t.deps.db.update(memberships).set({ role: "member" });
    expect((await a.get("/profile/website")).status).toBe(403);
    expect((await start(a)).status).toBe(403);
    expect((await a.post(`/profile/suggestions/${id}/accept`)).status).toBe(403);
    expect((await a.delete(`/profile/suggestions/${id}`)).status).toBe(403);
  });

  it("is part of the owner's download and goes when the company does", async () => {
    const browser = await signedUp(t);
    await start(browser);
    await suggest([["story.mission", "Feed Lagos well."]]);
    expect((await (await browser.get("/company/export.json")).json()).suggestions[0]).toMatchObject({ path: "story.mission", value: "Feed Lagos well." });
    expect((await browser.delete("/company", { confirmName: "Acme Foods" })).status).toBe(200);
    for (const table of ["website_imports", "profile_suggestions"]) {
      expect((await t.owner.query(`select count(*)::int as n from ${table}`)).rows[0].n).toBe(0);
    }
  });
});
