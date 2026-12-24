import { randomUUID } from "node:crypto";
import { expect, test as base, type Page } from "@playwright/test";
import pg from "pg";
import { APP_URL, OWNER_DATABASE_URL } from "../settings.js";

export interface Account {
  name: string;
  email: string;
  password: string;
  companyName: string;
}

/** Unique per call, so tests can run at the same time against one database. */
export function newAccount(): Account {
  const id = randomUUID().slice(0, 8);
  return {
    name: "Ada Owner",
    email: `owner-${id}@example.com`,
    password: "correct horse battery",
    companyName: `Acme ${id}`,
  };
}

export async function signIn(page: Page, { email, password }: Pick<Account, "email" | "password">): Promise<void> {
  // Sign-up has similar fields. Wait for this page, or they could be filled instead.
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function expectProfile(page: Page, title: string): Promise<void> {
  await expect(page).toHaveURL("/profiler");
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

export const test = base.extend<{ account: Account }, { database: pg.Pool }>({
  /** Outside row-level security, for state the interface cannot create or show. */
  database: [
    // Playwright insists on a destructured first argument, even an empty one.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const pool = new pg.Pool({ connectionString: OWNER_DATABASE_URL });
      await use(pool);
      await pool.end();
    },
    { scope: "worker" },
  ],

  /** A new owner, already signed in. Skips the form, which has its own test. */
  account: async ({ context }, use) => {
    const account = newAccount();
    const response = await context.request.post("/api/auth/sign-up/email", {
      headers: { origin: APP_URL },
      data: { ...account, consent: true },
    });
    expect(response.ok(), await response.text()).toBe(true);
    await use(account);
  },
});

export { expect };
