import { describe, expect, it, vi } from "vitest";
import { MemoryCache } from "./cache.js";
import { PublicMarketData } from "./market.js";

const jsonResponse = (body: unknown, ok = true, status = 200) =>
  ({ ok, status, json: async () => body }) as Response;
const goodTicker = { lastPrice: "0.25", quoteVolume: "1000000", priceChangePercent: "1.5" };

describe("PublicMarketData quotes", () => {
  it("returns DELAYED quotes for valid provider data and caches them", async () => {
    const fetchFn = vi.fn(async () => jsonResponse(goodTicker));
    const market = new PublicMarketData(new MemoryCache(), 30, { fetchFn: fetchFn as typeof fetch });
    const first = await market.quotes(["HBAR"]);
    expect(first[0]).toMatchObject({ symbol: "HBAR", price: 0.25, state: "DELAYED" });
    const second = await market.quotes(["HBAR"]);
    expect(second).toEqual(first);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["zero price", { ...goodTicker, lastPrice: "0" }],
    ["negative price", { ...goodTicker, lastPrice: "-3" }],
    ["non-numeric price", { ...goodTicker, lastPrice: "soon" }],
    ["missing price", { quoteVolume: "1", priceChangePercent: "1" }],
    ["negative volume", { ...goodTicker, quoteVolume: "-1" }],
    ["malformed payload", "not an object"],
    ["null payload", null],
  ])("rejects %s as NO_DATA and does not cache it", async (_label, payload) => {
    const fetchFn = vi.fn(async () => jsonResponse(payload));
    const market = new PublicMarketData(new MemoryCache(), 30, { fetchFn: fetchFn as typeof fetch });
    const quote = (await market.quotes(["HBAR"]))[0];
    expect(quote.state).toBe("NO_DATA");
    expect(quote.price).toBe(0);
    await market.quotes(["HBAR"]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("does not cache a partial failure", async () => {
    let calls = 0;
    const fetchFn = vi.fn(async () => (++calls === 1 ? jsonResponse(goodTicker) : jsonResponse({}, false, 500)));
    const market = new PublicMarketData(new MemoryCache(), 30, { fetchFn: fetchFn as typeof fetch });
    const quotes = await market.quotes(["HBAR", "BTC"]);
    expect(quotes.map((q) => q.state)).toEqual(["DELAYED", "NO_DATA"]);
    await market.quotes(["HBAR", "BTC"]);
    expect(fetchFn.mock.calls.length).toBeGreaterThan(2);
  });

  it("times out slow providers into NO_DATA", async () => {
    const fetchFn = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    const market = new PublicMarketData(new MemoryCache(), 30, { fetchFn: fetchFn as typeof fetch, timeoutMs: 20 });
    expect((await market.quotes(["HBAR"]))[0].state).toBe("NO_DATA");
  });

  it("survives network failures and invalid symbols without fetching", async () => {
    const fetchFn = vi.fn(async () => { throw new Error("network down"); });
    const market = new PublicMarketData(new MemoryCache(), 30, { fetchFn: fetchFn as typeof fetch });
    expect((await market.quotes(["HBAR"]))[0].state).toBe("NO_DATA");
    expect((await market.quotes(["../../etc"]))[0].state).toBe("NO_DATA");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe("PublicMarketData history", () => {
  const kline = (close: string, volume = "100") =>
    [1_700_000_000_000, "1", "1", "1", close, volume];

  it("returns validated rows", async () => {
    const fetchFn = vi.fn(async () => jsonResponse([kline("0.2"), kline("0.21", "120")]));
    const market = new PublicMarketData(new MemoryCache(), 30, { fetchFn: fetchFn as typeof fetch });
    const rows = await market.history("HBAR", 2);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ close: 0.21, volume: 120 });
  });

  it("drops rows with impossible prices or volumes", async () => {
    const fetchFn = vi.fn(async () => jsonResponse([
      kline("0"), kline("-1"), kline("abc"), kline("0.2", "-5"), "garbage", [1, 2], kline("0.3"),
    ]));
    const market = new PublicMarketData(new MemoryCache(), 30, { fetchFn: fetchFn as typeof fetch });
    const rows = await market.history("HBAR", 7);
    expect(rows).toHaveLength(1);
    expect(rows[0].close).toBe(0.3);
  });

  it("returns [] on network failure, provider error, timeout, and bad input", async () => {
    const down = new PublicMarketData(new MemoryCache(), 30, {
      fetchFn: (async () => { throw new Error("network down"); }) as typeof fetch,
    });
    expect(await down.history("HBAR", 30)).toEqual([]);
    const erroring = new PublicMarketData(new MemoryCache(), 30, {
      fetchFn: (async () => jsonResponse({}, false, 429)) as typeof fetch,
    });
    expect(await erroring.history("HBAR", 30)).toEqual([]);
    const slow = new PublicMarketData(new MemoryCache(), 30, {
      timeoutMs: 20,
      fetchFn: ((_url: string, init?: RequestInit) => new Promise<Response>((_r, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      })) as typeof fetch,
    });
    expect(await slow.history("HBAR", 30)).toEqual([]);
    expect(await down.history("HBAR", 0)).toEqual([]);
    expect(await down.history("bad symbol!", 30)).toEqual([]);
    const notArray = new PublicMarketData(new MemoryCache(), 30, {
      fetchFn: (async () => jsonResponse({ nope: true })) as typeof fetch,
    });
    expect(await notArray.history("HBAR", 30)).toEqual([]);
  });
});
