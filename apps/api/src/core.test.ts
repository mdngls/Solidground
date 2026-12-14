import { describe, expect, it } from "vitest";
import { Ledger } from "./accounting.js";
import { snapshot } from "./portfolio.js";
import { checkRisk } from "./risk.js";
import { OrderManager } from "./orders.js";
import { PaperExecutor, LiveExecutor, LIVE_CONFIRMATION } from "./execution.js";
import { reconcile } from "./reconciliation.js";
import { AuditLog, EmergencyShutdown } from "./monitoring.js";
import { signalToIntent } from "./strategies.js";

const buy = { symbol: "HBAR", side: "buy" as const, quantity: 100, price: 10 };

describe("risk", () => {
  it("accepts within limits, rejects oversize and unaffordable", () => {
    const pf = { cash: 100_000, positions: {}, equity: 100_000 };
    expect(() => checkRisk(buy, pf)).not.toThrow();
    expect(() => checkRisk({ ...buy, quantity: 2000 }, pf)).toThrow(/max notional/);
    expect(() => checkRisk(buy, { ...pf, cash: 10 })).toThrow(/Insufficient cash/);
    expect(() => checkRisk({ ...buy, side: "sell" }, pf)).toThrow(/Insufficient position/);
    expect(() => checkRisk({ ...buy, price: Number.NaN }, pf)).toThrow(/Invalid price/);
  });
});
describe("orders, idempotency, shutdown", () => {
  it("same key returns same order once", () => {
    const audit = new AuditLog(); const shutdown = new EmergencyShutdown(audit);
    const mgr = new OrderManager(audit, shutdown);
    const pf = { cash: 100_000, positions: {}, equity: 100_000 };
    const a = mgr.submit(buy, "key-1", pf); const b = mgr.submit(buy, "key-1", pf);
    expect(b.id).toBe(a.id); expect(mgr.orders).toHaveLength(1);
    expect(audit.records.some((r) => r.kind === "order_accepted")).toBe(true);
  });
  it("shutdown blocks new orders and execution", () => {
    const audit = new AuditLog(); const shutdown = new EmergencyShutdown(audit);
    const mgr = new OrderManager(audit, shutdown);
    shutdown.stop("test");
    expect(() => mgr.submit(buy, "k2", { cash: 1e5, positions: {}, equity: 1e5 })).toThrow(/shutdown/);
    shutdown.resume();
    const order = mgr.submit(buy, "k3", { cash: 1e5, positions: {}, equity: 1e5 });
    shutdown.stop("again");
    expect(() => new PaperExecutor(undefined, shutdown).execute(order)).toThrow(/shutdown/);
  });
});
describe("accounting and reconciliation", () => {
  it("ledger applies fills once and reconciles", () => {
    const ledger = new Ledger(10_000);
    const fill = { orderId: "o1", symbol: "HBAR", side: "buy" as const, quantity: 10, price: 10, fee: 1, at: new Date().toISOString() };
    ledger.apply(fill);
    expect(ledger.cash).toBe(9899); expect(snapshot(ledger, { HBAR: 12 }).equity).toBe(10019);
    expect(() => ledger.apply(fill)).toThrow(/Duplicate/);
    expect(reconcile(ledger, [fill]).ok).toBe(true);
    expect(reconcile(ledger, []).missingExternally).toEqual(["o1"]);
    expect(reconcile(ledger, [{ ...fill, fee: 2 }]).amountMismatches).toEqual(["o1"]);
  });
});
describe("execution modes", () => {
  it("paper fills; live fails closed at every gate", () => {
    const mgr = new OrderManager();
    const order = mgr.submit(buy, "paper-1", { cash: 1e5, positions: {}, equity: 1e5 });
    const fill = new PaperExecutor().execute(order);
    expect(fill.quantity).toBe(100); expect(fill.fee).toBeGreaterThan(0);
    const liveOrder = { ...order, mode: "live" as const };
    expect(() => new PaperExecutor().execute(liveOrder)).toThrow(/refuses live/);
    expect(() => new LiveExecutor({ enabled: false, hasCredentials: true, confirmation: LIVE_CONFIRMATION }).execute(liveOrder)).toThrow(/disabled/);
    expect(() => new LiveExecutor({ enabled: true, hasCredentials: true, confirmation: "" }).execute(liveOrder)).toThrow(/confirmation/);
    expect(() => new LiveExecutor({ enabled: true, hasCredentials: false, confirmation: LIVE_CONFIRMATION }).execute(liveOrder)).toThrow(/credentials/);
    expect(() => new LiveExecutor({ enabled: true, hasCredentials: true, confirmation: LIVE_CONFIRMATION }).execute(liveOrder)).toThrow(/not placed/);
  });
  it("strategy threshold", () => {
    expect(signalToIntent({ symbol: "HBAR", score: 0.2, price: 1 }, 10)).toBeNull();
    expect(signalToIntent({ symbol: "HBAR", score: -0.9, price: 1 }, 10)?.side).toBe("sell");
  });
});

describe("review regressions", () => {
  it("symbol case cannot bypass position cap or hide a held position", () => {
    const pf = { cash: 1e5, positions: { HBAR: 10_000 }, equity: 1e5 };
    expect(() => checkRisk({ symbol: "hbar", side: "buy", quantity: 1000, price: 9 }, pf)).toThrow(/Position exceeds/);
    expect(() => checkRisk({ symbol: "hbar", side: "sell", quantity: 10, price: 1 }, pf)).not.toThrow();
  });
  it("idempotency key reuse with a different order is rejected", () => {
    const mgr = new OrderManager();
    const pf = { cash: 1e5, positions: {}, equity: 1e5 };
    mgr.submit(buy, "dup", pf);
    expect(() => mgr.submit({ ...buy, symbol: "BTC" }, "dup", pf)).toThrow(/different order/);
    expect(() => mgr.submit(buy, "dup", pf, "live")).toThrow(/different order/);
    expect(mgr.submit({ ...buy, symbol: "hbar" }, "dup", pf).symbol).toBe("HBAR");
  });
  it("paper executor and markFilled each run once per order", () => {
    const mgr = new OrderManager();
    const order = mgr.submit(buy, "once", { cash: 1e5, positions: {}, equity: 1e5 });
    const ex = new PaperExecutor();
    ex.execute(order);
    expect(() => ex.execute(order)).toThrow(/already executed/);
    mgr.markFilled(order.id);
    expect(() => mgr.markFilled(order.id)).toThrow(/not accepted/);
  });
});
