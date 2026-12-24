import type { FieldValue, ItemValues } from "./values.js";

export type WebsiteImportStatus = "queued" | "running" | "ready" | "failed";

/** Why a website could not be read. Kept vague about networks on purpose. */
export const WEBSITE_FAILURES = {
  unreachable: "We could not open that website. Check the address and try again.",
  "no-text": "We could not find enough text to read on that website. You can fill in your profile by hand instead.",
  unfinished: "We could not finish reading your website. Please try again later.",
} as const;

export type WebsiteFailure = keyof typeof WEBSITE_FAILURES;

export interface WebsiteImportView {
  id: string;
  url: string;
  status: WebsiteImportStatus;
  failure: WebsiteFailure | null;
  createdAt: string;
}

/**
 * One value found on the website, waiting for the owner. For a collection it
 * is a single entry, so each product or person is accepted on its own.
 */
export interface SuggestionView {
  id: string;
  path: string;
  value: Exclude<FieldValue, unknown[]> | string[] | { label: string; url: string }[] | ItemValues;
  source: { label: string; url: string; at: string };
}

export interface WebsiteView {
  /** False when no AI provider is configured. */
  available: boolean;
  latest: WebsiteImportView | null;
  suggestions: SuggestionView[];
}
