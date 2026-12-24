import { expect, expectProfile, test } from "./fixtures.js";
import { LOGO, LOGO_SIZE } from "./logo.js";

test("edits fields and keeps them after a reload", async ({ page, account }) => {
  await page.goto("/profiler");
  await expectProfile(page, account.companyName);

  await page.getByRole("button", { name: "Add one-liner" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "One-liner" }).fill("Solar power for small shops.");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("One-liner saved")).toBeVisible();
  await expect(dialog).toBeHidden();

  // The second tag is still in the input when the form is saved.
  await page.getByRole("button", { name: "Add tone words" }).click();
  await dialog.getByRole("textbox", { name: "Tone words" }).fill("warm");
  await page.keyboard.press("Enter");
  await dialog.getByRole("textbox", { name: "Tone words" }).fill("direct");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Edit brand name" }).click();
  await dialog.getByRole("textbox", { name: "Brand name" }).fill("Sunny Shops");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  await page.reload();
  await expectProfile(page, "Sunny Shops");
  await expect(page.getByText("Solar power for small shops.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: /^(warm|direct)$/ })).toHaveText(["warm", "direct"]);
  await expect(page.getByText("3 of 40 fields filled")).toBeVisible();
});

test("finds fields by search and by what is missing", async ({ page, account }) => {
  await page.goto("/profiler");
  await expectProfile(page, account.companyName);
  const search = page.getByRole("textbox", { name: "Find a profile field" });
  const missingOnly = page.getByRole("button", { name: "Missing only" });
  const field = (name: string) => page.getByRole("heading", { level: 3, name, exact: true });

  await search.fill("brand name");
  await expect(field("Brand name")).toBeVisible();
  await expect(field("Website")).toBeHidden();

  // The brand name is filled in at sign-up.
  await missingOnly.click();
  await expect(missingOnly).toHaveAttribute("aria-pressed", "true");
  await expect(field("Brand name")).toBeHidden();

  await search.fill("no such field");
  await expect(page.getByRole("heading", { name: "No fields match these filters" })).toBeVisible();
  await page.getByRole("button", { name: "Show all fields" }).click();
  await expect(search).toHaveValue("");
  await expect(field("Brand name")).toBeVisible();
  await expect(field("Website")).toBeVisible();
});

test("uploads, shows and removes a logo", async ({ page, account }) => {
  await page.goto("/profiler");
  await expectProfile(page, account.companyName);
  const input = page.getByLabel("Upload your logo");
  const logo = page.getByRole("img", { name: "Company logo" });

  await input.setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await expect(page.getByRole("alert")).toHaveText("Upload a PNG, JPEG or WebP image.");
  await expect(logo).toBeHidden();

  await input.setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: LOGO });
  await expect(logo).toBeVisible();
  await expect(page.getByRole("alert")).toBeHidden();
  // Non-zero only once the browser has decoded the image the API served.
  await expect(logo).toHaveJSProperty("naturalWidth", LOGO_SIZE.width);

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(logo).toBeHidden();
  await expect(page.getByRole("button", { name: "Upload", exact: true })).toBeVisible();
});
