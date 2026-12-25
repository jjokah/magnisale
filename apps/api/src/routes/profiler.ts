import { Hono } from "hono";
import { getField, parseFieldValue } from "@magnisale/profiler";
import {
  acceptSuggestion,
  failWebsiteImport,
  IMPORTS_PER_DAY,
  ownerSource,
  readProfile,
  readWebsiteView,
  rejectSuggestion,
  removeLogo,
  startWebsiteImport,
  writeField,
} from "@magnisale/profiler/server";
import { fieldEditSchema, idParamSchema, PRIVACY_VERSION, websiteImportSchema } from "@magnisale/validation";
import type { AppEnv } from "../context.js";
import { aiProviderOf } from "../env.js";
import { limitBody } from "../middleware/security.js";
import { companyIdOf, requireCompany, requireOwner } from "../middleware/session.js";
import { validate } from "../middleware/validate.js";

export const profilerRoutes = new Hono<AppEnv>()
  .get("/", requireCompany, async (c) => c.json(await readProfile(c.var.deps.db, companyIdOf(c))))

  // An owner's inline edit of one field. `value: null` clears it.
  .patch("/fields", requireOwner, limitBody(2 * 1024 * 1024), validate("json", fieldEditSchema), async (c) => {
    const { path, value } = c.req.valid("json");
    const def = getField(path);
    if (!def) return c.json({ detail: "No such field." }, 404);

    const parsed = parseFieldValue(def, value);
    if (!parsed.ok) return c.json({ detail: parsed.message }, 422);

    // Clearing the field must also remove the stored pixels in the same transaction.
    const { db } = c.var.deps;
    const companyId = companyIdOf(c);
    const { data, updatedAt } = def.kind === "image"
      ? await removeLogo(db, companyId)
      : await writeField(db, companyId, def, parsed.value, ownerSource());
    return c.json({ path, field: data[def.key] ?? null, updatedAt });
  })

  // The website reader: its latest run and the values waiting for the owner.
  .get("/website", requireOwner, async (c) => {
    const { db, env } = c.var.deps;
    return c.json({ provider: aiProviderOf(env), ...(await readWebsiteView(db, companyIdOf(c))) });
  })

  .post("/website", requireOwner, validate("json", websiteImportSchema), async (c) => {
    const { db, env, jobs, log } = c.var.deps;
    const provider = aiProviderOf(env);
    if (!provider) return c.json({ detail: "Reading a website is not available yet." }, 503);
    const input = c.req.valid("json");
    // The owner agreed to a provider by name, so a change needs a fresh agreement.
    if (input.provider !== provider.name) {
      return c.json({ detail: `We now use ${provider.name} to read websites. Please check the details and agree again.` }, 409);
    }
    const parsed = parseFieldValue(getField("contact.website")!, input.url);
    if (!parsed.ok) return c.json({ detail: parsed.message }, 422);

    const companyId = companyIdOf(c);
    const started = await startWebsiteImport(db, companyId, {
      url: parsed.value as string,
      provider: provider.name,
      consentVersion: PRIVACY_VERSION,
    });
    if (!started.ok) {
      return started.reason === "busy"
        ? c.json({ detail: "We are already reading your website." }, 409)
        : c.json({ detail: `You can read a website ${IMPORTS_PER_DAY} times a day. Please try again tomorrow.` }, 429);
    }
    try {
      await jobs.send("profiler.read-website", { companyId, importId: started.importId });
    } catch (error) {
      log.error("Could not queue a website import", error);
      await failWebsiteImport(db, companyId, started.importId);
      return c.json({ detail: "We could not start reading your website. Please try again." }, 503);
    }
    return c.json({ ok: true as const }, 202);
  })

  .post("/suggestions/:id/accept", requireOwner, validate("param", idParamSchema), async (c) => {
    const result = await acceptSuggestion(c.var.deps.db, companyIdOf(c), c.req.valid("param").id);
    if (!result.ok) {
      return result.reason === "missing"
        ? c.json({ detail: "That suggestion was already handled." }, 404)
        : c.json({ detail: result.message }, 422);
    }
    return c.json({ path: result.path, field: result.data[result.key] ?? null, updatedAt: result.updatedAt });
  })

  .delete("/suggestions/:id", requireOwner, validate("param", idParamSchema), async (c) => {
    if (!(await rejectSuggestion(c.var.deps.db, companyIdOf(c), c.req.valid("param").id))) {
      return c.json({ detail: "That suggestion was already handled." }, 404);
    }
    return c.json({ ok: true as const });
  });
