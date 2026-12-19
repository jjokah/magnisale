import {
  FIELDS,
  getField,
  SECTION_IDS,
  type ProfileView,
  type Source,
  type StoredField,
} from "@magnisale/profiler";
import { describe, expect, it } from "vitest";
import { committedTags, draftToPayload, initialDraft } from "../src/modules/profiler/draft";
import { profileSections, sectionText, withSavedField } from "../src/modules/profiler/profile";

const source: Source = { kind: "owner", label: "You", at: "2026-05-21T08:00:00.000Z" };
const brandName: StoredField = { value: "Tempest", source };
const brand = getField("identity.brandName")!;

function profile(): ProfileView {
  const sections = Object.fromEntries(SECTION_IDS.map((id) => [id, {}])) as ProfileView["sections"];
  sections.identity.brandName = brandName;
  return { schemaVersion: 1, sections, updatedAt: source.at };
}

describe("Profile navigation", () => {
  it("counts all fields once and preserves progress when filtering out completed fields", () => {
    const { sections } = profile();
    const all = profileSections(sections, "", false);
    expect(all.flatMap((group) => group.visible)).toHaveLength(FIELDS.length);
    const missing = profileSections(sections, "   ", true);
    expect(missing.flatMap((group) => group.visible)).toHaveLength(FIELDS.length - 1);
    expect(missing.find((group) => group.id === brand.section)).toMatchObject({ filled: 1 });
    expect(missing.flatMap((group) => group.visible)).not.toContain(brand);
  });

  it("finds fields by section and nested label and combines both filters", () => {
    const { sections } = profile();
    const search = (term: string, missing = false) => profileSections(sections, term, missing).flatMap((s) => s.visible);
    expect(search("  PRICING  offerings ")).toEqual([getField("offerings.items")]);
    expect(search("brand name")).toContain(brand);
    expect(search("brand name", true)).not.toContain(brand);
    expect(search("field that does not exist")).toEqual([]);
  });
});

describe("Copying visible profile text", () => {
  it("respects search and missing-only filters and leaves out media and internal data", () => {
    const { sections } = profile();
    const { identity } = sections;
    identity.industry = { value: "Research", source };
    identity.logo = { value: { asset: "logo", updatedAt: source.at }, source };
    const text = (term: string, missing = false) =>
      sectionText(profileSections(sections, term, missing).find((s) => s.id === "identity")!, identity);
    expect(text("")).toBe("Identity\nBrand name — Tempest\nIndustry — Research");
    expect(text("industry")).toBe("Identity\nIndustry — Research");
    expect(text("", true)).toBe("");
    expect(text("logo")).toBe("");
  });

  it("renders collection labels, tags and links without exposing item IDs or unknown keys", () => {
    const { sections } = profile();
    sections.offerings.items = {
      value: [{ id: "internal-id", source, values: { name: "Training", benefits: ["Remote", "Self-paced"], extra: "Private" } }],
      source,
    };
    sections.contact.socialLinks = { value: [{ label: "Web", url: "https://example.com" }], source };
    const groups = profileSections(sections, "", false);
    expect(sectionText(groups.find((s) => s.id === "offerings")!, sections.offerings))
      .toBe("Offerings\nProducts and services\n1. Training\n  Key benefits — Remote, Self-paced");
    expect(sectionText(groups.find((s) => s.id === "contact")!, sections.contact))
      .toBe("Contact\nWeb — https://example.com");
  });
});

describe("Applying a confirmed field save", () => {
  it("retains unrelated fields, removes a cleared value, and never mutates the previous profile", () => {
    const before = profile();
    const field = { value: "Software", source };
    const date = "2026-05-22T08:00:00.000Z";
    const added = withSavedField(before, getField("identity.industry")!, field, date);
    expect(added.updatedAt).toBe(date);
    expect(added.sections.identity).toEqual({ brandName, industry: field });
    expect(added.sections.story).toBe(before.sections.story);
    expect(before.sections.identity).toEqual({ brandName });
    const cleared = withSavedField(added, brand, null, date);
    expect(cleared.sections.identity).toEqual({ industry: field });
    expect(added.sections.identity.brandName).toBe(brandName);
  });

  it("does not wind the profile timestamp back on a no-op in an older section", () => {
    const unchanged = withSavedField(profile(), brand, brandName, "2026-05-18T08:00:00.000Z");
    expect(unchanged.updatedAt).toBe(source.at);
  });
});

describe("Profile editor payloads", () => {
  it("includes uncommitted text and deduplicates a pasted list case-insensitively", () => {
    const draft = { items: ["Trust"], text: " Speed, speed, TRUST, , Clarity " };
    expect(committedTags(draft)).toEqual(["Trust", "Speed", "Clarity"]);
    expect(draftToPayload(getField("story.values")!, draft)).toEqual(["Trust", "Speed", "Clarity"]);
  });

  it("retains item IDs and tags, drops blank rows and never sends UI keys or source information", () => {
    const def = getField("offerings.items")!;
    const item = { id: "p1", values: { name: "Support", benefits: ["Fast"] }, source };
    const initial = initialDraft(def, { value: [item], source });
    expect(draftToPayload(def, initial)).toEqual([{ id: item.id, values: item.values }]);
    const payload = draftToPayload(def, [
      { key: "new-1", values: { name: "  ", benefits: { items: [], text: " ," } } },
      { key: "new-2", values: { name: " Training ", benefits: { items: [], text: " remote " } } },
    ]);
    expect(payload).toEqual([{ values: { name: "Training", benefits: ["remote"] } }]);
  });

  it("drops empty links but keeps partial rows for validation and treats blank text as clearing", () => {
    const link = { label: "LinkedIn", url: "" };
    expect(draftToPayload(getField("contact.socialLinks")!, [{ label: "", url: "  " }, link])).toEqual([link]);
    expect(draftToPayload(brand, " ")).toBeNull();
  });
});
