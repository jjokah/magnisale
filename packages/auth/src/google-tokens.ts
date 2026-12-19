import { symmetricEncrypt } from "better-auth/crypto";
import { and, count, eq, gt, or, sql } from "drizzle-orm";
import { accounts, type Db } from "@magnisale/db";
import type { Auth } from "./index.js";

const PAGE_SIZE = 100;

// Match Better Auth's OAuth reader. It treats versioned envelopes and
// even-length hexadecimal values as encrypted. Never rewrite either format,
// including when a previous key is unavailable.
function isPlaintext(column: typeof accounts.accessToken | typeof accounts.refreshToken) {
  return sql<boolean>`${column} <> '' and ${column} not like '$ba$%'
    and (length(${column}) % 2 = 1 or ${column} ~ '[^0-9a-fA-F]')`;
}

const access = isPlaintext(accounts.accessToken);
const refresh = isPlaintext(accounts.refreshToken);
const legacyGoogle = and(eq(accounts.providerId, "google"), or(access, refresh));

/** Read-only preflight. No token values leave PostgreSQL. */
export async function countLegacyGoogleTokens(db: Db): Promise<number> {
  const [result] = await db.select({ total: count() }).from(accounts).where(legacyGoogle);
  return result!.total;
}

/** Upgrade only legacy Google grants, using Better Auth's configured storage key. */
export async function upgradeGoogleTokens(db: Db, auth: Auth): Promise<number> {
  if (!auth.options.account?.encryptOAuthTokens) throw new Error("OAuth token encryption must be enabled.");
  const { secretConfig: key } = await auth.$context;
  let after: string | undefined;
  let updated = 0;

  for (;;) {
    // Lock matching rows before reading them, so the upgrade cannot overwrite
    // a concurrent sign-in's fresh tokens. A retry skips completed pages.
    const page = await db.transaction(async (tx) => {
      const rows = await tx
        .select({
          id: accounts.id,
          accessToken: sql<string | null>`case when ${access} then ${accounts.accessToken} end`,
          refreshToken: sql<string | null>`case when ${refresh} then ${accounts.refreshToken} end`,
        })
        .from(accounts)
        .where(and(legacyGoogle, after ? gt(accounts.id, after) : undefined))
        .orderBy(accounts.id)
        .limit(PAGE_SIZE)
        .for("update");

      for (const row of rows) {
        await tx
          .update(accounts)
          .set({
            accessToken: row.accessToken ? await symmetricEncrypt({ key, data: row.accessToken }) : undefined,
            refreshToken: row.refreshToken ? await symmetricEncrypt({ key, data: row.refreshToken }) : undefined,
          })
          .where(eq(accounts.id, row.id));
      }
      return { count: rows.length, lastId: rows.at(-1)?.id };
    });
    updated += page.count;
    if (page.count < PAGE_SIZE) return updated;
    after = page.lastId;
  }
}
