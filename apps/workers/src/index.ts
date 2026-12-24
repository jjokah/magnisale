import { createAi } from "@magnisale/agent-core";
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

// Without a key the reader stays off, and the API does not offer it.
const apiKey = process.env.ANTHROPIC_API_KEY;
if (apiKey) {
  const reader = {
    db,
    ai: createAi({ apiKey, model: process.env.PROFILER_AI_MODEL || undefined }),
    fetchPage: createPageFetcher({ userAgent: "MagnisaleProfiler/1.0 (+https://magnisale.com)" }),
    log: console,
  };
  // Mostly waiting on the network, so one slow website need not hold up the next.
  await workJob(boss, "profiler.read-website", (ids) => runWebsiteImport(reader, ids), { concurrency: 3 });
}
console.info(`Workers started. Website reader: ${apiKey ? "on" : "off"}.`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void boss
      .stop({ graceful: true, timeout: 20_000 })
      .then(() => pool.end())
      .then(() => process.exit(0));
  });
}
