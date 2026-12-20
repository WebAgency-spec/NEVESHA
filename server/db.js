import { readFile } from "node:fs/promises";
import { Pool } from "pg";

export const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 4,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000
    })
  : null;

let schemaReady = false;

if (pool) {
  pool.on("error", (error) => {
    console.error("Unexpected idle database connection error:", error.message);
  });
}

export async function initializeDatabase() {
  if (!pool) {
    console.warn("DATABASE_URL is not configured. Neon setup is pending.");
    return false;
  }

  const schemaUrl = new URL("../db/schema.sql", import.meta.url);
  const schema = await readFile(schemaUrl, "utf8");
  await pool.query(schema);
  schemaReady = true;
  console.log("Neon connected and NEVESHA application tables are ready.");
  return true;
}

export async function getDatabaseStatus() {
  if (!pool) return { database: "not_configured", schemaReady: false };

  try {
    await pool.query("SELECT 1");
    return { database: "connected", schemaReady };
  } catch (error) {
    console.error("Neon connection check failed:", error.message);
    return { database: "unavailable", schemaReady: false };
  }
}
