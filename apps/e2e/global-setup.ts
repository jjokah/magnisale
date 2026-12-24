import { createTestDatabase, truncateAll } from "@magnisale/db/testing";
import pg from "pg";
import { DATABASE_URL, OWNER_DATABASE_URL } from "./settings.js";

export default async function globalSetup(): Promise<void> {
  await createTestDatabase(OWNER_DATABASE_URL, new URL(DATABASE_URL).password);
  const owner = new pg.Pool({ connectionString: OWNER_DATABASE_URL });
  try {
    await truncateAll(owner);
  } finally {
    await owner.end();
  }
}
