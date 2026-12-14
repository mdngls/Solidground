import type { PortfolioSnapshot } from "./portfolio.js";
export interface OrderIntent { symbol: string; side: "buy" | "sell"; quantity: number; price: number; }
export interface RiskLimits { maxOrderNotional: number; maxPositionNotional: number; maxOrdersPerDay: number; }
export const DEFAULT_LIMITS: RiskLimits = { maxOrderNotional: 10_000, maxPositionNotional: 25_000, maxOrdersPerDay: 100 };
export function validateIntent(intent: OrderIntent): void {
  if (!intent.symbol?.trim()) throw new Error("Symbol required");
  if (intent.side !== "buy" && intent.side !== "sell") throw new Error("Invalid side");
  if (!Number.isFinite(intent.quantity) || intent.quantity <= 0) throw new Error("Invalid quantity");
  if (!Number.isFinite(intent.price) || intent.price <= 0) throw new Error("Invalid price");
}
export function checkRisk(intent: OrderIntent, portfolio: PortfolioSnapshot, limits: RiskLimits = DEFAULT_LIMITS, ordersToday = 0): void {
  validateIntent(intent);
  const notional = intent.quantity * intent.price;
  if (notional > limits.maxOrderNotional) throw new Error("Order exceeds max notional");
  if (ordersToday >= limits.maxOrdersPerDay) throw new Error("Daily order limit reached");
  const held = portfolio.positions[intent.symbol.trim().toUpperCase()] ?? 0;
  if (intent.side === "buy") {
    if (notional > portfolio.cash) throw new Error("Insufficient cash for order");
    if ((held + intent.quantity) * intent.price > limits.maxPositionNotional) throw new Error("Position exceeds max notional");
  } else if (held < intent.quantity) throw new Error("Insufficient position for order");
}
