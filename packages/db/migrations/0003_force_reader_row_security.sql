-- As in 0001: the policies bind the table owner too.
ALTER TABLE "website_imports" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "profile_suggestions" FORCE ROW LEVEL SECURITY;
