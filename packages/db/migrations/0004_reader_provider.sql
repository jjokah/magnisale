-- Readings from before this column, on development machines only, were agreed to with this provider named.
ALTER TABLE "website_imports" ADD COLUMN "provider" text DEFAULT 'Anthropic' NOT NULL;--> statement-breakpoint
ALTER TABLE "website_imports" ALTER COLUMN "provider" DROP DEFAULT;
