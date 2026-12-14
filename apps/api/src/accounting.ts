export interface Fill { orderId: string; symbol: string; side: "buy" | "sell"; quantity: number; price: number; fee: number; at: string; }
export interface LedgerEntry extends Fill { cashAfter: number; }
export class Ledger {
  cash: number; positions = new Map<string, number>(); entries: LedgerEntry[] = [];
  constructor(startingCash = 100_000) {
    if (!Number.isFinite(startingCash) || startingCash < 0) throw new Error("Invalid starting cash");
    this.cash = startingCash;
  }
  apply(fill: Fill): LedgerEntry {
    if (!fill.orderId || !fill.symbol) throw new Error("Fill requires orderId and symbol");
    if (![fill.quantity, fill.price, fill.fee].every(Number.isFinite) || fill.quantity <= 0 || fill.price <= 0 || fill.fee < 0)
      throw new Error("Invalid fill amounts");
    if (this.entries.some((e) => e.orderId === fill.orderId)) throw new Error(`Duplicate fill for order ${fill.orderId}`);
    const notional = fill.quantity * fill.price;
    const held = this.positions.get(fill.symbol) ?? 0;
    if (fill.side === "buy") {
      if (notional + fill.fee > this.cash) throw new Error("Insufficient cash");
      this.cash -= notional + fill.fee; this.positions.set(fill.symbol, held + fill.quantity);
    } else {
      if (held < fill.quantity) throw new Error("Insufficient position");
      if (fill.fee > notional) throw new Error("Fee exceeds proceeds");
      this.cash += notional - fill.fee;
      const left = held - fill.quantity;
      if (left === 0) this.positions.delete(fill.symbol); else this.positions.set(fill.symbol, left);
    }
    const entry = { ...fill, cashAfter: this.cash };
    this.entries.push(entry); return entry;
  }
}
