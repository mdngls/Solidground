import type pg from "pg";
export { createPool, dbHealthy } from "./db.js";
/** Run work in one Postgres transaction; rolls back on any failure. */
export async function withTransaction<T>(pool: pg.Pool, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally { client.release(); }
}
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, idempotency_key TEXT UNIQUE NOT NULL, symbol TEXT NOT NULL,
  side TEXT NOT NULL, quantity NUMERIC NOT NULL, price NUMERIC NOT NULL,
  mode TEXT NOT NULL, status TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS fills (
  order_id TEXT PRIMARY KEY REFERENCES orders(id), symbol TEXT NOT NULL, side TEXT NOT NULL,
  quantity NUMERIC NOT NULL, price NUMERIC NOT NULL, fee NUMERIC NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY, kind TEXT NOT NULL, detail JSONB NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());`;
