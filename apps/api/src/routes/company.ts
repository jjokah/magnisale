import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { deleteCookie } from "hono/cookie";
import { companies, memberships, setCompany, users, verifications } from "@magnisale/db";
import {
  LOGO_MAX_BYTES,
  normaliseLogo,
  readLogo,
  readLogoInTx,
  readProfileInTx,
  readSuggestionsInTx,
  removeLogo,
  saveLogo,
} from "@magnisale/profiler/server";
import { deleteCompanySchema, logoUploadSchema, renameCompanySchema } from "@magnisale/validation";
import type { AppEnv } from "../context.js";
import { limitBody } from "../middleware/security.js";
import { companyIdOf, requireCompany, requireOwner } from "../middleware/session.js";
import { validate } from "../middleware/validate.js";

export const companyRoutes = new Hono<AppEnv>()
  .patch("/", requireOwner, validate("json", renameCompanySchema), async (c) => {
    const { name } = c.req.valid("json");
    await c.var.deps.db.update(companies).set({ name }).where(eq(companies.id, companyIdOf(c)));
    return c.json({ ok: true as const });
  })

  // The profile's identity.logo references assets.logo. A download contains the
  // saved PNG as { mime, dataBase64, updatedAt }, or null when no logo exists.
  .get("/export.json", requireOwner, async (c) => {
    const { db } = c.var.deps;
    const companyId = companyIdOf(c);
    // Read a single snapshot so the profile and logo cannot disagree if the
    // owner edits the profile or deletes the organisation in a different tab.
    const snapshot = await db.transaction(
      async (tx) => {
        await setCompany(tx, companyId);
        const [company] = await tx
          .select({
            name: companies.name,
            createdAt: companies.createdAt,
            sharedWithMagnisaleAt: companies.sharedWithMagnisaleAt,
          })
          .from(companies)
          .where(eq(companies.id, companyId));
        if (!company) return null;
        const members = await tx
          .select({
            name: users.name,
            email: users.email,
            role: memberships.role,
            consentAt: users.consentAt,
            consentVersion: users.consentVersion,
          })
          .from(memberships)
          .innerJoin(users, eq(users.id, memberships.userId))
          .where(eq(memberships.organizationId, companyId));
        const profile = await readProfileInTx(tx, companyId);
        const logo = await readLogoInTx(tx, companyId);
        const suggestions = await readSuggestionsInTx(tx, companyId);
        return { company, members, profile, suggestions, logo };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
    if (!snapshot) return c.json({ detail: "Organisation not found." }, 404);
    const { company, members, profile, suggestions, logo } = snapshot;

    c.header("Content-Disposition", 'attachment; filename="magnisale-profile.json"');
    return c.body(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          company,
          members,
          profile,
          suggestions,
          assets: {
            logo: logo ? { mime: logo.mime, dataBase64: logo.bytes.toString("base64"), updatedAt: logo.updatedAt } : null,
          },
        },
        null,
        2,
      ),
      200,
      { "Content-Type": "application/json" },
    );
  })

  // Requires the exact name, so it cannot happen by accident.
  .delete("/", requireOwner, validate("json", deleteCompanySchema), async (c) => {
    const { db, auth, env } = c.var.deps;
    const { confirmName } = c.req.valid("json");
    const companyId = companyIdOf(c);
    const deleted = await db.transaction(async (tx) => {
      // Keep a concurrent rename from invalidating the confirmation mid-delete.
      const [company] = await tx.select({ name: companies.name }).from(companies).where(eq(companies.id, companyId)).for("update");
      if (!company || confirmName.trim() !== company.name) return false;
      // v1 accounts belong to one company, so the accounts go with it. Sessions,
      // profile and assets follow by cascade.
      const members = await tx
        .select({ userId: memberships.userId })
        .from(memberships)
        .where(eq(memberships.organizationId, companyId));
      await tx.delete(companies).where(eq(companies.id, companyId));
      if (members.length > 0) {
        const userIds = members.map((m) => m.userId);
        // Pending password reset records hold the user id without a foreign key.
        await tx.delete(verifications).where(inArray(verifications.value, userIds));
        await tx.delete(users).where(inArray(users.id, userIds));
      }
      return true;
    });
    if (!deleted) return c.json({ detail: "Type your organisation's name exactly to confirm." }, 422);

    const { authCookies } = await auth.$context;
    deleteCookie(c, authCookies.sessionToken.name, { path: "/", secure: env.NODE_ENV === "production" });
    return c.json({ ok: true as const });
  })

  .get("/logo", requireCompany, async (c) => {
    const asset = await readLogo(c.var.deps.db, companyIdOf(c));
    if (!asset) return c.json({ detail: "No logo yet." }, 404);
    return c.body(new Uint8Array(asset.bytes), 200, { "Content-Type": asset.mime });
  })

  .post(
    "/logo",
    requireOwner,
    limitBody(LOGO_MAX_BYTES + 64 * 1024),
    validate("form", logoUploadSchema),
    async (c) => {
      const { file } = c.req.valid("form");
      if (file.size > LOGO_MAX_BYTES) return c.json({ detail: "That is too large to upload." }, 413);
      const png = await normaliseLogo(Buffer.from(await file.arrayBuffer()));
      if (!png) return c.json({ detail: "Upload a PNG, JPEG or WebP image." }, 422);
      await saveLogo(c.var.deps.db, companyIdOf(c), png);
      return c.json({ ok: true as const });
    },
  )

  .delete("/logo", requireOwner, async (c) => {
    await removeLogo(c.var.deps.db, companyIdOf(c));
    return c.json({ ok: true as const });
  });
