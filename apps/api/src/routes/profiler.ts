import { Hono } from "hono";
import { getField, parseFieldValue } from "@magnisale/profiler";
import { ownerSource, readProfile, removeLogo, writeField } from "@magnisale/profiler/server";
import { fieldEditSchema } from "@magnisale/validation";
import type { AppEnv } from "../context.js";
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
  });
