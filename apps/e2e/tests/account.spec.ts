import { expect, expectProfile, newAccount, signIn, test } from "./fixtures.js";

test("signs up once the privacy notice is accepted", async ({ page }) => {
  const account = newAccount();
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill(account.name);
  await page.getByLabel("Company name").fill(account.companyName);
  await page.getByLabel("Work email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);

  const consent = page.getByRole("checkbox", { name: /privacy notice/ });
  const create = page.getByRole("button", { name: "Create account" });
  await create.click();
  // The browser holds the form back and moves to the box that needs ticking.
  await expect(consent).toBeFocused();
  await expect(page).toHaveURL("/sign-up");

  await consent.check();
  await create.click();
  await expectProfile(page, account.companyName);
  await expect(page.getByText("1 of 40 fields filled")).toBeVisible();
});

test("finishes onboarding for an account without an organisation", async ({ page, account, database }) => {
  // The state a first Google sign-in leaves behind: a user, no company, no consent.
  await database.query(
    "delete from companies using memberships, users where companies.id = memberships.company_id and users.id = memberships.user_id and users.email = $1",
    [account.email],
  );
  await database.query("update users set consent_at = null, consent_version = null where email = $1", [account.email]);

  await page.goto("/profiler");
  await expect(page).toHaveURL("/welcome");
  await expect(page.getByText(account.email)).toBeVisible();
  await page.getByLabel("Company name").fill("Second Start Ltd");
  await page.getByRole("checkbox", { name: /privacy notice/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expectProfile(page, "Second Start Ltd");

  const { rows } = await database.query("select consent_at, consent_version from users where email = $1", [account.email]);
  expect(rows).toEqual([{ consent_at: expect.any(Date), consent_version: expect.any(String) }]);
});

test("signs out in every tab and back in", async ({ page, context, account }) => {
  await page.goto("/profiler");
  await expectProfile(page, account.companyName);
  const otherTab = await context.newPage();
  await otherTab.goto("/settings");
  await expect(otherTab.getByRole("heading", { level: 1, name: account.companyName })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");
  await expect(otherTab).toHaveURL("/sign-in");
  await page.goto("/profiler");
  await expect(page).toHaveURL("/sign-in");

  await signIn(page, { email: account.email, password: "not the password" });
  await expect(page.getByRole("alert")).toHaveText("That email and password do not match.");

  await signIn(page, account);
  await expectProfile(page, account.companyName);
});
