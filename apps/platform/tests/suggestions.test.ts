import { SECTION_IDS, type ProfileView, type Source, type SuggestionView } from "@magnisale/profiler";
import { describe, expect, it } from "vitest";
import { suggestionRows } from "../src/modules/profiler/suggestions";

const owner: Source = { kind: "owner", label: "You", at: "2026-12-01T08:00:00.000Z" };
const from = { label: "acme.ng", url: "https://acme.ng/about", at: "2026-12-24T08:00:00.000Z" };
const suggestion = (id: string, path: string, value: SuggestionView["value"]): SuggestionView => ({ id, path, value, source: from });

function sections(): ProfileView["sections"] {
  const all = Object.fromEntries(SECTION_IDS.map((id) => [id, {}])) as ProfileView["sections"];
  all.identity.brandName = { value: "Acme", source: owner };
  all.offerings.items = { value: [{ id: "a", values: { name: "Lunch" }, source: owner }], source: owner };
  return all;
}

describe("suggestionRows", () => {
  it("shows what accepting would change", () => {
    const rows = suggestionRows(
      [
        suggestion("1", "identity.brandName", "Acme Foods"),
        suggestion("2", "story.mission", "Feed Lagos well."),
        suggestion("3", "offerings.items", { name: " LUNCH " }),
        suggestion("4", "offerings.items", { name: "Dinner" }),
        suggestion("5", "removed.field", "x"),
      ],
      sections(),
    );
    expect(rows.map((r) => [r.id, r.current?.value])).toEqual([
      ["1", "Acme"],
      ["2", undefined],
      ["3", [{ id: "a", values: { name: "Lunch" }, source: owner }]],
      ["4", undefined],
    ]);
    expect(rows[0]!.proposed.source).toEqual({ kind: "website", label: "acme.ng", at: from.at });
    expect(rows[3]!.proposed.value).toEqual([{ id: "4", values: { name: "Dinner" }, source: rows[3]!.proposed.source }]);
  });
});
