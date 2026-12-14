import type { OrderIntent } from "./risk.js";
export interface Signal { symbol: string; score: number; price: number; }
export function signalToIntent(signal: Signal, quantity: number, threshold = 0.5): OrderIntent | null {
  if (!Number.isFinite(signal.score) || signal.score < -1 || signal.score > 1) throw new Error("Invalid signal score");
  if (Math.abs(signal.score) < threshold) return null;
  return { symbol: signal.symbol, side: signal.score > 0 ? "buy" : "sell", quantity, price: signal.price };
}
