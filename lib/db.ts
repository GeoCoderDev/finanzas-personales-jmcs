import pg from "pg";

pg.types.setTypeParser(1082, (v) => v); // DATE como texto AAAA-MM-DD, sin zonas horarias
pg.types.setTypeParser(20, (v) => Number(v)); // BIGINT (céntimos)

const globalForPg = globalThis as unknown as { pool?: pg.Pool };

export function db() {
  if (!globalForPg.pool) {
    if (!process.env.DATABASE_URL) throw new Error("Falta la variable DATABASE_URL");
    globalForPg.pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
  }
  return globalForPg.pool;
}

export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>) {
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
