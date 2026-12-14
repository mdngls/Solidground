import type { Fill, Ledger } from "./accounting.js";
export interface ReconciliationResult { ok: boolean; missingLocally: string[]; missingExternally: string[]; amountMismatches: string[]; }
export function reconcile(ledger: Ledger, externalFills: Fill[]): ReconciliationResult {
  const local = new Map(ledger.entries.map((e) => [e.orderId, e]));
  const external = new Map(externalFills.map((e) => [e.orderId, e]));
  const missingLocally = [...external.keys()].filter((id) => !local.has(id));
  const missingExternally = [...local.keys()].filter((id) => !external.has(id));
  const amountMismatches: string[] = [];
  for (const [id, ext] of external) {
    const loc = local.get(id); if (!loc) continue;
    if (loc.symbol !== ext.symbol || loc.side !== ext.side || loc.quantity !== ext.quantity || loc.price !== ext.price || loc.fee !== ext.fee)
      amountMismatches.push(id);
  }
  return { ok: !missingLocally.length && !missingExternally.length && !amountMismatches.length, missingLocally, missingExternally, amountMismatches };
}
