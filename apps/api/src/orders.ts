import { checkRisk, type OrderIntent, type RiskLimits, DEFAULT_LIMITS } from "./risk.js";
import type { PortfolioSnapshot } from "./portfolio.js";
import { AuditLog, EmergencyShutdown } from "./monitoring.js";
export type OrderStatus = "accepted" | "filled" | "rejected";
export interface Order extends OrderIntent { id: string; idempotencyKey: string; status: OrderStatus; mode: "paper" | "live"; createdAt: string; }
export class OrderManager {
  private byKey = new Map<string, Order>(); orders: Order[] = []; private seq = 0;
  constructor(private audit = new AuditLog(), private shutdown = new EmergencyShutdown(audit), private limits: RiskLimits = DEFAULT_LIMITS) {}
  submit(intent: OrderIntent, idempotencyKey: string, portfolio: PortfolioSnapshot, mode: "paper" | "live" = "paper"): Order {
    if (!idempotencyKey?.trim()) throw new Error("Idempotency key required");
    const normalized: OrderIntent = { ...intent, symbol: intent.symbol?.trim().toUpperCase() };
    const existing = this.byKey.get(idempotencyKey);
    if (existing) {
      if (existing.symbol !== normalized.symbol || existing.side !== normalized.side ||
          existing.quantity !== normalized.quantity || existing.price !== normalized.price ||
          existing.mode !== mode)
        throw new Error("Idempotency key already used for a different order");
      return existing;
    }
    this.shutdown.assertRunning();
    checkRisk(normalized, portfolio, this.limits, this.orders.length);
    const order: Order = { ...normalized, id: `ord-${++this.seq}`,
      idempotencyKey, status: "accepted", mode, createdAt: new Date().toISOString() };
    this.byKey.set(idempotencyKey, order); this.orders.push(order);
    this.audit.record("order_accepted", { id: order.id, mode, symbol: order.symbol });
    return order;
  }
  markFilled(id: string): Order {
    const order = this.orders.find((o) => o.id === id);
    if (!order) throw new Error(`Unknown order ${id}`);
    if (order.status !== "accepted") throw new Error(`Order ${id} is ${order.status}, not accepted`);
    order.status = "filled"; this.audit.record("order_filled", { id }); return order;
  }
}
