import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/env.js";

const production = {
  NODE_ENV: "production",
  APP_URL: "https://app.example.com/",
  DATABASE_URL: "postgres://user@localhost/example",
  BETTER_AUTH_SECRET: "example-production-secret-for-tests",
};

describe("production configuration", () => {
  it("normalises the configured platform origin for auth and API checks", () => {
    expect(loadEnv(production).APP_URL).toBe("https://app.example.com");
  });

  it("refuses unsafe origins", () => {
    for (const APP_URL of ["http://app.example.com", "https://user@app.example.com", "https://app.example.com/other"]) {
      expect(() => loadEnv({ ...production, APP_URL })).toThrow("APP_URL");
    }
  });

  it("rejects the development fallback and blank or short secrets", () => {
    const development = loadEnv({ NODE_ENV: "development", APP_URL: "http://localhost:5173", BETTER_AUTH_SECRET: undefined });
    for (const BETTER_AUTH_SECRET of [development.BETTER_AUTH_SECRET, " ".repeat(40), "short"]) {
      expect(() => loadEnv({ ...production, BETTER_AUTH_SECRET })).toThrow("BETTER_AUTH_SECRET");
    }
  });
});
