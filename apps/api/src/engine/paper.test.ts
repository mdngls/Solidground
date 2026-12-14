import { describe, expect, it } from "vitest";
import { MAX_FEE_BPS, MAX_SLIPPAGE_BPS, PaperAccount } from "./paper.js";

describe("paper execution guardrails", () => {
  it.each([
    ["zero price", { price: 0 }],
    ["negative price", { price: -1 }],
    ["NaN price", { price: Number.NaN }],
    ["infinite price", { price: Number.POSITIVE_INFINITY }],
    ["zero quantity", { quantity: 0 }],
    ["negative quantity", { quantity: -5 }],
    ["NaN quantity", { quantity: Number.NaN }],
    ["infinite quantity", { quantity: Number.POSITIVE_INFINITY }],
    ["negative fee", { feeBps: -1 }],
    ["excessive fee", { feeBps: MAX_FEE_BPS + 1 }],
    ["NaN fee", { feeBps: Number.NaN }],
    ["negative slippage", { slippageBps: -1 }],
    ["excessive slippage", { slippageBps: MAX_SLIPPAGE_BPS + 1 }],
    ["slippage that would erase a sell price", { slippageBps: 10_000 }],
    ["empty symbol", { symbol: "  " }],
  ])("rejects %s and leaves the ledger untouched", (_label, patch) => {
    const acct = new PaperAccount(10_000);
    const order = { symbol: "HBAR", side: "buy" as const, quantity: 100, price: 0.2, ...patch };
    expect(() => acct.execute(order)).toThrow();
    expect(acct.cash).toBe(10_000);
    expect(acct.positions.size).toBe(0);
    expect(acct.log).toHaveLength(0);
  });

  it("rejects invalid sides and starting cash", () => {
    const acct = new PaperAccount(10_000);
    expect(() => acct.execute({ symbol: "HBAR", side: "hold" as never, quantity: 1, price: 1 })).toThrow();
    expect(() => new PaperAccount(-1)).toThrow();
    expect(() => new PaperAccount(Number.NaN)).toThrow();
  });

  it("buy accounting: slippage, fee, cash, and average price", () => {
    const acct = new PaperAccount(10_000);
    // fill = 0.20 * 1.001 = 0.2002; notional = 200.20; fee = 200.20 * 0.001 = 0.2002
    const r = acct.execute({ symbol: "HBAR", side: "buy", quantity: 1000, price: 0.2, feeBps: 10, slippageBps: 10 });
    expect(r.fee).toBeCloseTo(0.2002);
    expect(r.cash).toBeCloseTo(10_000 - 200.20 - 0.2002);
    expect(acct.positions.get("HBAR")).toMatchObject({ quantity: 1000 });
    expect(acct.positions.get("HBAR")?.avgPrice).toBeCloseTo(0.2002);

    acct.execute({ symbol: "HBAR", side: "buy", quantity: 1000, price: 0.3, feeBps: 0, slippageBps: 0 });
    expect(acct.positions.get("HBAR")?.quantity).toBe(2000);
    expect(acct.positions.get("HBAR")?.avgPrice).toBeCloseTo((200.20 + 300) / 2000);
  });

  it("sell accounting: proceeds minus fee, partial then full close", () => {
    const acct = new PaperAccount(10_000);
    acct.execute({ symbol: "HBAR", side: "buy", quantity: 1000, price: 0.2, feeBps: 0, slippageBps: 0 });
    expect(acct.cash).toBeCloseTo(9_800);
    // fill = 0.25 * 0.999 = 0.24975; notional = 99.90; fee = 0.0999
    const r = acct.execute({ symbol: "HBAR", side: "sell", quantity: 400, price: 0.25, feeBps: 10, slippageBps: 10 });
    expect(r.fee).toBeCloseTo(0.0999);
    expect(r.cash).toBeCloseTo(9_800 + 99.90 - 0.0999);
    expect(acct.positions.get("HBAR")?.quantity).toBe(600);
    expect(acct.positions.get("HBAR")?.avgPrice).toBeCloseTo(0.2);
    acct.execute({ symbol: "HBAR", side: "sell", quantity: 600, price: 0.25, feeBps: 0, slippageBps: 0 });
    expect(acct.positions.has("HBAR")).toBe(false);
    expect(acct.cash).toBeCloseTo(9_800 + 99.90 - 0.0999 + 150);
  });

  it("rejects buys beyond cash, including fees", () => {
    const acct = new PaperAccount(100);
    expect(() => acct.execute({ symbol: "HBAR", side: "buy", quantity: 1000, price: 0.2 })).toThrow(/Insufficient paper cash/);
    // Notional exactly equals cash, but the fee pushes it over.
    expect(() => acct.execute({ symbol: "HBAR", side: "buy", quantity: 500, price: 0.2, feeBps: 10, slippageBps: 0 }))
      .toThrow(/Insufficient paper cash/);
    expect(acct.cash).toBe(100);
    expect(acct.log).toHaveLength(0);
  });

  it("rejects sells beyond the held position", () => {
    const acct = new PaperAccount(10_000);
    expect(() => acct.execute({ symbol: "HBAR", side: "sell", quantity: 1, price: 0.2 }))
      .toThrow(/Insufficient paper position/);
    acct.execute({ symbol: "HBAR", side: "buy", quantity: 100, price: 0.2, feeBps: 0, slippageBps: 0 });
    expect(() => acct.execute({ symbol: "HBAR", side: "sell", quantity: 101, price: 0.2 }))
      .toThrow(/Insufficient paper position/);
    expect(acct.positions.get("HBAR")?.quantity).toBe(100);
  });

  it("zero fee and zero slippage are allowed; defaults still apply", () => {
    const acct = new PaperAccount(10_000);
    const zero = acct.execute({ symbol: "HBAR", side: "buy", quantity: 100, price: 1, feeBps: 0, slippageBps: 0 });
    expect(zero.fee).toBe(0);
    expect(zero.cash).toBe(9_900);
    const withDefaults = new PaperAccount(10_000)
      .execute({ symbol: "HBAR", side: "buy", quantity: 100, price: 1 });
    expect(withDefaults.fee).toBeGreaterThan(0);
    expect(withDefaults.cash).toBeLessThan(9_900);
  });
});
