import type { PaperOrder } from "@solid-ground/shared";
/** Paper-trading engine. Simulation only — this system never places real orders,
 *  never signs with a wallet, and holds no keys. Inputs are validated strictly:
 *  impossible prices, quantities, fees, or slippage are rejected before any
 *  accounting changes, so a bad order can never corrupt the simulated ledger. */
export interface PaperPosition { symbol: string; quantity: number; avgPrice: number; }

/** Guardrail caps: 1_000 bps = 10%. Anything beyond is treated as bad input. */
export const MAX_FEE_BPS = 1_000;
export const MAX_SLIPPAGE_BPS = 1_000;
export const DEFAULT_FEE_BPS = 10;
export const DEFAULT_SLIPPAGE_BPS = 5;

function validateBps(value: number | undefined, fallback: number, max: number, name: string): number {
  const bps = value ?? fallback;
  if (typeof bps !== "number" || !Number.isFinite(bps) || bps < 0 || bps > max) {
    throw new Error(`Invalid ${name}: must be between 0 and ${max} bps`);
  }
  return bps;
}

export class PaperAccount {
  cash: number; positions = new Map<string, PaperPosition>(); log: Array<PaperOrder & { fee: number; at: string }> = [];
  constructor(startingCash = 100_000) {
    if (typeof startingCash !== "number" || !Number.isFinite(startingCash) || startingCash < 0) {
      throw new Error("Starting paper cash must be a finite, non-negative number");
    }
    this.cash = startingCash;
  }
  execute(order: PaperOrder): { fee: number; cash: number } {
    if (!order || typeof order.symbol !== "string" || order.symbol.trim() === "") {
      throw new Error("Invalid paper order symbol");
    }
    if (order.side !== "buy" && order.side !== "sell") throw new Error("Invalid paper order side");
    if (typeof order.quantity !== "number" || !Number.isFinite(order.quantity) || order.quantity <= 0) {
      throw new Error("Invalid paper order quantity: must be finite and positive");
    }
    if (typeof order.price !== "number" || !Number.isFinite(order.price) || order.price <= 0) {
      throw new Error("Invalid paper order price: must be finite and positive");
    }
    const feeBps = validateBps(order.feeBps, DEFAULT_FEE_BPS, MAX_FEE_BPS, "fee");
    const slippageBps = validateBps(order.slippageBps, DEFAULT_SLIPPAGE_BPS, MAX_SLIPPAGE_BPS, "slippage");

    const symbol = order.symbol.trim().toUpperCase();
    const slip = 1 + (slippageBps / 10_000) * (order.side === "buy" ? 1 : -1);
    const fill = order.price * slip;
    if (!Number.isFinite(fill) || fill <= 0) throw new Error("Impossible paper execution price");
    const notional = fill * order.quantity;
    const fee = notional * (feeBps / 10_000);
    if (!Number.isFinite(notional) || notional <= 0 || !Number.isFinite(fee) || fee < 0) {
      throw new Error("Impossible paper order value");
    }

    if (order.side === "buy") {
      if (notional + fee > this.cash) throw new Error("Insufficient paper cash");
      const p = this.positions.get(symbol) ?? { symbol, quantity: 0, avgPrice: 0 };
      p.avgPrice = (p.avgPrice * p.quantity + notional) / (p.quantity + order.quantity);
      p.quantity += order.quantity;
      this.cash -= notional + fee;
      this.positions.set(symbol, p);
    } else {
      const p = this.positions.get(symbol);
      if (!p || p.quantity < order.quantity) throw new Error("Insufficient paper position");
      if (fee > notional) throw new Error("Paper fee exceeds sale proceeds");
      this.cash += notional - fee;
      p.quantity -= order.quantity;
      if (p.quantity === 0) this.positions.delete(symbol);
      else this.positions.set(symbol, p);
    }
    this.log.push({ ...order, symbol, fee, at: new Date().toISOString() });
    return { fee, cash: this.cash };
  }
}
