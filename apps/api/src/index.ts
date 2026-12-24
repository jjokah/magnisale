import { serve } from "@hono/node-server";
import { countLegacyGoogleTokens, upgradeGoogleTokens } from "@magnisale/auth";
import { createApp } from "./app.js";
import { createDeps } from "./context.js";
import { loadEnv } from "./env.js";

const env = loadEnv();
const deps = createDeps(env);

// The admin command uses the API's validated production key. A normal server
// start never scans accounts, and omitting --apply only counts matching rows.
if (process.argv[2] === "google-tokens") {
  const option = process.argv[3];
  if (env.NODE_ENV !== "production") throw new Error("Use the API's production configuration for this command.");
  if (process.argv.length > 4 || (option !== undefined && option !== "--apply")) {
    throw new Error("Usage: node index.js google-tokens [--apply]");
  }
  try {
    const pending = await countLegacyGoogleTokens(deps.db);
    if (option === "--apply") {
      const updated = pending ? await upgradeGoogleTokens(deps.db, deps.auth) : 0;
      if (pending && await countLegacyGoogleTokens(deps.db)) throw new Error("Upgrade incomplete.");
      deps.log.info(`Google accounts upgraded: ${updated}`);
    } else {
      deps.log.info(`Google accounts needing token encryption: ${pending}`);
    }
  } catch {
    // A database or provider error could contain credentials.
    deps.log.error("Could not check or upgrade Google token storage. Check the database and authentication configuration.");
    process.exitCode = 1;
  } finally {
    await deps.pool.end();
  }
} else {
  const app = createApp(deps);

  // In production only Caddy can reach this port: compose publishes no other.
  const hostname = env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1";
  const server = serve({ fetch: app.fetch, port: env.PORT, hostname }, ({ port }) => {
    deps.log.info(`API listening on http://${hostname}:${port}`);
  });

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      server.close(() => {
        void deps.jobs.stop().then(() => deps.pool.end()).then(() => process.exit(0));
      });
    });
  }
}
