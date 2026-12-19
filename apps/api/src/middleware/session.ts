import { eq } from "drizzle-orm";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { companies, memberships } from "@magnisale/db";
import type { AppEnv, SessionContext } from "../context.js";

async function loadSession(c: Context<AppEnv>): Promise<SessionContext | null> {
  const { auth, db } = c.var.deps;
  const result = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!result) return null;

  const { id, email, name, isStaff } = result.user;
  const [company] = await db
    .select({ id: companies.id, name: companies.name, role: memberships.role })
    .from(memberships)
    .innerJoin(companies, eq(companies.id, memberships.organizationId))
    .where(eq(memberships.userId, id))
    .limit(1);
  return { user: { id, email, name, isStaff: isStaff === true }, company: company ?? null };
}

export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const session = await loadSession(c);
  if (!session) return c.json({ detail: "Please sign in." }, 401);
  c.set("session", session);
  await next();
});

function requireMembership(ownerOnly: boolean) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const session = await loadSession(c);
    if (!session) return c.json({ detail: "Please sign in." }, 401);
    // A different tab can change the shared cookie while this tab still holds
    // the old profile. Treat the expected id as a precondition only. The
    // session remains authoritative even for image and download links.
    const expected = [c.req.header("x-magnisale-company"), c.req.query("companyId")];
    if (expected.some((id) => id !== undefined && id !== session.company?.id)) {
      return c.json({
        code: "COMPANY_CHANGED",
        detail: "Your active organisation changed. Reload the page before continuing.",
      }, 409);
    }
    if (!session.company) return c.json({ detail: "Finish setting up your organisation first." }, 403);
    if (ownerOnly && session.company.role !== "owner") {
      return c.json({ detail: "Only the organisation owner can do that." }, 403);
    }
    c.set("session", session);
    await next();
  });
}

export const requireCompany = requireMembership(false);
export const requireOwner = requireMembership(true);

/** The caller's company. Only valid behind requireCompany or requireOwner. */
export function companyIdOf(c: Context<AppEnv>): string {
  const companyId = c.var.session?.company?.id;
  if (!companyId) throw new Error("companyIdOf used on a route without requireCompany");
  return companyId;
}
