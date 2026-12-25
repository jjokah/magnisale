import { describe, expect, it } from "vitest";
import { privacyNotice } from "../src/content/privacy";

const text = (ai: Parameters<typeof privacyNotice>[0]) => JSON.stringify(privacyNotice(ai));

describe("privacy notice", () => {
  it("names the provider in use, its country and how it handles the text", () => {
    const notice = text({ name: "Example", country: "Kenya", handling: "Example keeps nothing." });
    expect(notice).toContain("to Example, an AI provider in Kenya, to suggest");
    expect(notice).toContain("Example keeps nothing.");
  });

  it("says nothing is sent only when the reader is known to be off", () => {
    expect(text(null)).toContain("switched off");
    expect(text(undefined)).not.toContain("switched off");
    expect(text(undefined)).toContain("name of the AI provider should appear here");
  });
});
