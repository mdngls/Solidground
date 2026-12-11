import { describe, expect, it } from "vitest";
import { pearson, partialCorrelation, splitHalfStability } from "./correlation.js";
import { clr, shares, transformUniverse } from "./transforms.js";
import { PaperAccount } from "./paper.js";
import { isPublicEvmAddress } from "../services/wallets.js";

describe("correlation engine", () => {
  it("pearson is 1 for identical series, -1 for inverted", () => {
    expect(pearson([1, 2, 3, 4], [1, 2, 3, 4])).toBeCloseTo(1);
    expect(pearson([1, 2, 3, 4], [4, 3, 2, 1])).toBeCloseTo(-1);
  });
  it("partial correlation removes a common factor", () => {
    const c = [1, 2, 3, 4, 5, 6, 7, 8];
    const a = c.map((x) => x + 0.01), b = c.map((x) => x - 0.01);
    expect(Math.abs(partialCorrelation(a, b, c))).toBeLessThan(0.99);
  });
  it("shares sum to 1 and CLR is centred", () => {
    const sh = shares([50, 30, 20]);
    expect(sh.reduce((x, y) => x + y, 0)).toBeCloseTo(1);
    expect(clr(sh).reduce((x, y) => x + y, 0)).toBeCloseTo(0);
  });
  it("transformUniverse produces CLR dollar-volume share", () => {
    const out = transformUniverse({ A: [10, 11], B: [20, 19] }, { A: [100, 120], B: [50, 60] }, "clrDollarVolumeShare");
    expect(out.A).toHaveLength(2);
  });
  it("split-half stability reports a gap", () => {
    expect(splitHalfStability([1, 2, 3, 4, 5, 6], [1, 2, 3, 6, 5, 4]).gap).toBeGreaterThan(0);
  });
});
describe("paper account + wallet validation", () => {
  it("paper buy charges fees and tracks cash", () => {
    const acct = new PaperAccount(10_000);
    const r = acct.execute({ symbol: "HBAR", side: "buy", quantity: 1000, price: 0.2 });
    expect(r.fee).toBeGreaterThan(0); expect(r.cash).toBeLessThan(10_000);
  });
  it("only public EVM addresses validate", () => {
    expect(isPublicEvmAddress("0x" + "a".repeat(40))).toBe(true);
    expect(isPublicEvmAddress("not-a-key")).toBe(false);
  });
});
