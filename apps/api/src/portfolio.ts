import type { Ledger } from "./accounting.js";
export interface PortfolioSnapshot { cash: number; positions: Record<string, number>; equity: number; }
export function snapshot(ledger: Ledger, prices: Record<string, number> = {}): PortfolioSnapshot {
  const positions = Object.fromEntries(ledger.positions);
  let equity = ledger.cash;
  for (const [symbol, qty] of Object.entries(positions)) {
    const price = prices[symbol];
    if (price !== undefined) {
      if (!Number.isFinite(price) || price <= 0) throw new Error(`Invalid price for ${symbol}`);
      equity += qty * price;
    }
  }
  return { cash: ledger.cash, positions, equity };
}
