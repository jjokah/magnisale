import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { companyPolicy, timestamptz } from "./columns.js";
import { companies } from "./core.js";

export const profileSections = pgTable(
  "profile_sections",
  {
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    section: text("section").notNull(),
    schemaVersion: integer("schema_version").notNull(),
    /** Typed by @magnisale/profiler, which owns the shape. */
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.companyId, t.section] }), companyPolicy("profile_sections")],
);

/** One reading of a company's website. The pages themselves are never stored. */
export const websiteImports = pgTable(
  "website_imports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    /** queued, running, ready or failed. */
    status: text("status").notNull().default("queued"),
    failure: text("failure"),
    /** True until the reading ends. */
    active: boolean("active").notNull().default(true),
    /** The notice shown when the owner agreed to this reading, at created_at. */
    consentVersion: text("consent_version").notNull(),
    /** The AI provider the owner agreed to. The job runs with no other. */
    provider: text("provider").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_website_imports_active").on(t.companyId).where(sql`active`),
    index("idx_website_imports_company").on(t.companyId, t.createdAt),
    companyPolicy("website_imports"),
  ],
);

/** Values waiting for the owner. Accepting or rejecting one deletes it. */
export const profileSuggestions = pgTable(
  "profile_suggestions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    importId: uuid("import_id")
      .notNull()
      .references(() => websiteImports.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    path: text("path").notNull(),
    /** Typed by @magnisale/profiler, which owns the shape. */
    value: jsonb("value").$type<unknown>().notNull(),
    sourceLabel: text("source_label").notNull(),
    sourceUrl: text("source_url").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [index("idx_profile_suggestions_company").on(t.companyId, t.position), companyPolicy("profile_suggestions")],
);
