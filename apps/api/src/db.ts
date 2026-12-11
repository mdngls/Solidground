import pg from "pg";
/** Postgres pool (optional in dev: API runs without DATABASE_URL for market/engine routes). */
export function createPool(databaseUrl?: string): pg.Pool | null {
  return databaseUrl ? new pg.Pool({ connectionString: databaseUrl, max: 10 }) : null;
}
export async function dbHealthy(pool: pg.Pool | null): Promise<boolean> {
  if (!pool) return false;
  try { await pool.query("SELECT 1"); return true; } catch { return false; }
}
