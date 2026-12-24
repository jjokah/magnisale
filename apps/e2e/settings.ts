// Fixed local addresses, so a stray environment variable can never point these
// tests at a real service. The ports differ from `pnpm dev`, which can stay up.
export const API_PORT = 8090;
export const APP_PORT = 5183;
export const APP_URL = `http://localhost:${APP_PORT}`;

// Emptied at the start of every run.
export const DATABASE_URL = "postgres://magnisale_app:magnisale_app@localhost:5433/magnisale_e2e";
export const OWNER_DATABASE_URL = "postgres://magnisale:magnisale@localhost:5433/magnisale_e2e";
