import { createAi } from "@magnisale/agent-core";
import { readAiSettings } from "@magnisale/agent-core/providers";
import { createDb } from "@magnisale/db";
import { createPageFetcher } from "@magnisale/integrations";
import { runWebsiteImport } from "@magnisale/profiler/server/website";
import { createBoss, workJob } from "@magnisale/queue";
import { sweepExpiredAuth } from "./jobs/system/auth-sweep.js";

const DEV_DATABASE_URL = "postgres://magnisale_app:magnisale_app@localhost:5433/magnisale";

const url = process.env.DATABASE_URL ?? (process.env.NODE_ENV === "production" ? null : DEV_DATABASE_URL);
if (!url) throw new Error("DATABASE_URL must be set in production.");

const { db, pool } = createDb(url);
const boss = createBoss(url, "worker");
boss.on("error", (error) => console.error("pg-boss:", error));

await boss.start();
await workJob(boss, "system.auth-sweep", async () => {
  const removed = await sweepExpiredAuth(db);
  console.info(`Auth sweep removed ${removed.sessions} session(s) and ${removed.verifications} token(s).`);
});

// Without a key, a provider and a model the reader stays off, and the API does not offer it.
const apiKey = process.env.AI_API_KEY;
const ai = readAiSettings(process.env);
if (apiKey && ai.ok) {
  const deps = {
    db,
    ai: createAi({ apiKey, settings: ai.settings }),
    provider: ai.settings.provider.name,
    fetchPage: createPageFetcher({ userAgent: "MagnisaleProfiler/1.0 (+https://magnisale.com)" }),
    log: console,
  };
  // Mostly waiting on the network, so one slow website need not hold up the next.
  await workJob(boss, "profiler.read-website", (ids) => runWebsiteImport(deps, ids), { concurrency: 3 });
}
const reader = !apiKey ? "off" : ai.ok ? `on, with ${ai.settings.provider.name} ${ai.settings.model}` : `off, because ${ai.problem}`;
console.info(`Workers started. Website reader: ${reader}.`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void boss
      .stop({ graceful: true, timeout: 20_000 })
      .then(() => pool.end())
      .then(() => process.exit(0));
  });
}
