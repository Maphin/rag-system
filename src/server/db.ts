import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { ragConfig } from "./config";

type GlobalWithPool = typeof globalThis & {
  ragCourseworkPool?: Pool;
};

const globalWithPool = globalThis as GlobalWithPool;

export function getPool() {
  if (!globalWithPool.ragCourseworkPool) {
    globalWithPool.ragCourseworkPool = new Pool({
      connectionString: ragConfig.databaseUrl,
      max: 10,
    });
  }

  return globalWithPool.ragCourseworkPool;
}

export async function query<T extends QueryResultRow>(
  text: string,
  params: readonly unknown[] = [],
) {
  return getPool().query<T>(text, [...params]);
}

export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>,
) {
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function closeDatabase() {
  if (globalWithPool.ragCourseworkPool) {
    await globalWithPool.ragCourseworkPool.end();
    globalWithPool.ragCourseworkPool = undefined;
  }
}
