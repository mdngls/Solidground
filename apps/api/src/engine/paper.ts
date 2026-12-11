import type { PaperOrder } from "@solid-ground/shared";
/** Paper-trading engine. Simulation only — this system never places real orders. */
export interface PaperPosition { symbol: string; quantity: number; avgPrice: number; }
export class PaperAccount {
  cash: number; positions = new Map<string, PaperPosition>(); log: Array<PaperOrder & { fee: number; at: string }> = [];
  constructor(startingCash = 100_000) { this.cash = startingCash; }
  execute(order: PaperOrder): { fee: number; cash: number } {
    const slip = 1 + ((order.slippageBps ?? 5) / 10_000) * (order.side === "buy" ? 1 : -1);
    const fill = order.price * slip;
    const notional = fill * order.quantity;
    const fee = notional * ((order.feeBps ?? 10) / 10_000);
    if (order.side === "buy") {
      if (notional + fee > this.cash) throw new Error("Insufficient paper cash");
      this.cash -= notional + fee;
      const p = this.positions.get(order.symbol) ?? { symbol: order.symbol, quantity: 0, avgPrice: 0 };
      p.avgPrice = (p.avgPrice * p.quantity + notional) / (p.quantity + order.quantity);
      p.quantity += order.quantity; this.positions.set(order.symbol, p);
    } else {
      const p = this.positions.get(order.symbol);
      if (!p || p.quantity < order.quantity) throw new Error("Insufficient paper position");
      this.cash += notional - fee; p.quantity -= order.quantity;
    }
    this.log.push({ ...order, fee, at: new Date().toISOString() });
    return { fee, cash: this.cash };
  }
}
