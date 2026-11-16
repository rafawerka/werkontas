import type { Config } from "drizzle-kit";

try {
  process.loadEnvFile(".env.local");
} catch {
  // sem .env.local: usa as variáveis do ambiente (ex.: Vercel)
}

const url = process.env.DATABASE_URL;
const base = { schema: "./src/lib/db/schema.ts", dialect: "postgresql" as const };

// Sem DATABASE_URL: banco local embutido (PGlite) em ./.pglite
const config: Config =
  !url || url.startsWith("file:")
    ? { ...base, driver: "pglite", dbCredentials: { url: url?.slice(5) || "./.pglite" } }
    : { ...base, dbCredentials: { url } };

export default config;
