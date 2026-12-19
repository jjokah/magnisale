import { Hono } from "hono";
import { CLIENT_IP_HEADER, CompanyAlreadyExistsError, createCompanyForUser } from "@magnisale/auth";
import { onboardingSchema } from "@magnisale/validation";
import type { AppEnv } from "../context.js";
import { clientAddress, limitBody } from "../middleware/security.js";
import { requireUser } from "../middleware/session.js";
import { validate } from "../middleware/validate.js";

/** Better Auth's own endpoints, under /api/auth. */
export const authHandler = new Hono<AppEnv>()
  // Companies are created by the sign-up and welcome flows, after consent. The
  // plugin's endpoints for managing them stay closed until teams ship.
  .all("/organization/*", (c) => c.json({ detail: "Not found." }, 404))
  .on(["GET", "POST"], "/*", limitBody(64 * 1024), (c) => {
    const headers = new Headers(c.req.raw.headers);
    headers.set(CLIENT_IP_HEADER, clientAddress(c));
    return c.var.deps.auth.handler(new Request(c.req.raw, { headers }));
  });

/** The signed-in person, under /api/v1/account. */
export const accountRoutes = new Hono<AppEnv>()
  .get("/me", requireUser, (c) => {
    const { user, company } = c.var.session;
    return c.json({ user, company, needsOnboarding: !company });
  })

  // Google sign-ups arrive with no company and no consent yet.
  .post("/onboarding", requireUser, validate("json", onboardingSchema), async (c) => {
    const { user, company } = c.var.session;
    const conflict = { detail: "Your organisation is already set up." };
    if (company) return c.json(conflict, 409);

    const { companyName, consent } = c.req.valid("json");
    try {
      await createCompanyForUser(c.var.deps, user.id, companyName, consent);
    } catch (error) {
      if (error instanceof CompanyAlreadyExistsError) return c.json(conflict, 409);
      throw error;
    }
    return c.json({ ok: true as const });
  });
