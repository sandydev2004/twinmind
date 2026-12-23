import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { isNeonDatabaseConfigured } from "@/lib/env";

export type AppDatabase = NeonHttpDatabase<typeof schema>;

let cachedDb: AppDatabase | null = null;
let cachedUrl: string | null = null;

/**
 * Returns a Drizzle ORM client backed by Neon's pooled serverless HTTP driver.
 * Uses DATABASE_URL exclusively on the server side.
 */
export function getDb(): AppDatabase {
  if (!isNeonDatabaseConfigured()) {
    throw new Error(
      "Neon PostgreSQL is not configured. Please set DATABASE_URL in server environment variables."
    );
  }
  const url = process.env.DATABASE_URL!;
  if (!cachedDb || cachedUrl !== url) {
    const client = neon(url);
    cachedDb = drizzle(client, { schema });
    cachedUrl = url;
  }
  return cachedDb;
}

export * from "./schema";
