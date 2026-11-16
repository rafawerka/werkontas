import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __mfDb?: Promise<DB> };

export function getDb(): Promise<DB> {
  globalForDb.__mfDb ??= createDb();
  return globalForDb.__mfDb;
}

async function createDb(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url && !url.startsWith("file:")) {
    // prepare: false funciona com os poolers do Neon e do Supabase.
    const client = postgres(url, { prepare: false, max: 3 });
    return drizzle(client, { schema });
  }
  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL não configurada.");
  }
  // Desenvolvimento local sem Postgres: banco embutido em ./.pglite
  // (crie as tabelas antes com `npm run db:push`).
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
  return drizzlePglite(new PGlite(url?.slice(5) || "./.pglite"), { schema }) as unknown as DB;
}

export { schema };
