import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadEnvConfig } from "@next/env";
import { Pool } from "pg";

loadEnvConfig(process.cwd());

const databaseUrl =
  process.env.DATABASE_URL ??
  "postgres://rag:rag@localhost:5432/rag_coursework";

async function main() {
  const schemaPath = resolve(process.cwd(), "db", "schema.sql");
  const sql = await readFile(schemaPath, "utf8");
  const pool = new Pool({ connectionString: databaseUrl });

  try {
    await pool.query(sql);
    console.log("Database schema migrated successfully.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Database migration failed.");
  console.error(error);
  process.exit(1);
});
