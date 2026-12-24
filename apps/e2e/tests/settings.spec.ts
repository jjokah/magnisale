import { readFile } from "node:fs/promises";
import { expect, expectProfile, signIn, test } from "./fixtures.js";
import { LOGO, LOGO_SIZE, pngSize } from "./logo.js";

test("downloads the edited profile and logo as JSON", async ({ page, account }) => {
  await page.goto("/profiler");
  await expectProfile(page, account.companyName);
  await page.getByRole("button", { name: "Add one-liner" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "One-liner" }).fill("Solar power for small shops.");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await page.getByLabel("Upload your logo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: LOGO });
  await expect(page.getByRole("img", { name: "Company logo" })).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download my data" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("magnisale-profile.json");

  const data = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(data.company.name).toBe(account.companyName);
  expect(data.members).toEqual([expect.objectContaining({ email: account.email, role: "owner" })]);
  expect(data.profile.sections.identity.oneLiner.value).toBe("Solar power for small shops.");
  expect(data.assets.logo.mime).toBe("image/png");
  expect(pngSize(Buffer.from(data.assets.logo.dataBase64, "base64"))).toEqual(LOGO_SIZE);
});

test("deletes the organisation only after its name is confirmed", async ({ page, account, database }) => {
  await page.goto("/settings");
  const open = page.getByRole("button", { name: "Delete organisation" });
  const dialog = page.getByRole("dialog");
  const confirmation = dialog.getByRole("textbox");
  const confirm = dialog.getByRole("button", { name: "Delete everything" });

  // Cancel with the name already typed, the closest a person gets to deleting.
  await open.click();
  await expect(confirm).toBeDisabled();
  await confirmation.fill(account.companyName);
  await expect(confirm).toBeEnabled();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await open.click();
  await expect(confirmation).toHaveValue("");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: account.companyName })).toBeVisible();

  await open.click();
  await confirmation.fill("Another company");
  await expect(confirm).toBeDisabled();
  await confirmation.fill(account.companyName);
  await confirm.click();
  await expect(page).toHaveURL("/sign-up");

  const { rows } = await database.query(
    "select (select count(*)::int from users where email = $1) as users, (select count(*)::int from companies where name = $2) as companies",
    [account.email, account.companyName],
  );
  expect(rows).toEqual([{ users: 0, companies: 0 }]);
  await page.getByRole("link", { name: "Sign in" }).click();
  await signIn(page, account);
  await expect(page.getByRole("alert")).toHaveText("That email and password do not match.");
});
