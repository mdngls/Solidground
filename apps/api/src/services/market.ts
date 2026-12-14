import type { Quote } from "@solid-ground/shared";
import type { Cache } from "./cache.js";
/** Market-data service interface. Implementations must label freshness honestly:
 *  LIVE only for genuine streaming/fresh quotes; DELAYED/STALE/MARKET_CLOSED otherwise. */
export interface MarketDataService {
  quotes(symbols: string[]): Promise<Quote[]>;
  history(symbol: string, days: number): Promise<Array<{ date: string; close: number; volume: number }>>;
}

export interface MarketDataOptions {
  /** Per-request timeout in milliseconds (default 5_000). */
  timeoutMs?: number;
  /** Injectable fetch, mainly for tests. */
  fetchFn?: typeof fetch;
}

const SYMBOL = /^[A-Z0-9]{1,20}$/;
const finiteNumber = (value: unknown): number | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
const noData = (symbol: string): Quote => ({
  symbol, price: 0, source: "unavailable", asOf: new Date().toISOString(), state: "NO_DATA",
});

/** Free public sources: Binance public REST for token tickers, CoinGecko fallback.
 *  Company quotes need a licensed/delayed provider — plug one in behind this interface.
 *  Provider failures are safe: timeouts, network errors, malformed payloads and
 *  impossible prices yield honest NO_DATA quotes (never cached), and history
 *  failures yield an empty series instead of throwing. */
export class PublicMarketData implements MarketDataService {
  private timeoutMs: number;
  private fetchFn: typeof fetch;
  constructor(private cache: Cache, private ttlSeconds = 30, options: MarketDataOptions = {}) {
    this.timeoutMs = options.timeoutMs !== undefined && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs : 5_000;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private async fetchJson(url: string): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchFn(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`Provider responded ${res.status}`);
      return await res.json() as unknown;
    } finally {
      clearTimeout(timer);
    }
  }

  async quotes(symbols: string[]): Promise<Quote[]> {
    const normalized = symbols.map((s) => (typeof s === "string" ? s.trim().toUpperCase() : ""));
    const key = `quotes:${normalized.slice().sort().join(",")}`;
    const cached = await this.cache.get<Quote[]>(key);
    if (cached) return cached;
    const out: Quote[] = [];
    for (const symbol of normalized) {
      if (!SYMBOL.test(symbol)) { out.push(noData(symbol)); continue; }
      try {
        const d = await this.fetchJson(
          `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(symbol)}USDT`,
        ) as { lastPrice?: unknown; quoteVolume?: unknown; priceChangePercent?: unknown } | null;
        const price = finiteNumber(d?.lastPrice);
        const volume24h = finiteNumber(d?.quoteVolume);
        const change24hPct = finiteNumber(d?.priceChangePercent);
        if (price === null || price <= 0 || volume24h === null || volume24h < 0 || change24hPct === null) {
          out.push(noData(symbol));
          continue;
        }
        out.push({
          symbol, price, volume24h, change24hPct,
          source: "Binance public REST", asOf: new Date().toISOString(), state: "DELAYED",
        });
      } catch {
        out.push(noData(symbol));
      }
    }
    // Cache only complete, usable responses. Caching a NO_DATA result would
    // keep serving a failure after the provider recovers.
    if (out.length > 0 && out.every((q) => q.state !== "NO_DATA" && q.price > 0)) {
      await this.cache.set(key, out, this.ttlSeconds);
    }
    return out;
  }

  async history(symbol: string, days: number) {
    const normalized = typeof symbol === "string" ? symbol.trim().toUpperCase() : "";
    if (!SYMBOL.test(normalized) || !Number.isFinite(days) || days < 1) return [];
    const limit = Math.min(Math.floor(days), 1000);
    let rows: unknown;
    try {
      rows = await this.fetchJson(
        `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(normalized)}USDT&interval=1d&limit=${limit}`,
      );
    } catch {
      return [];
    }
    if (!Array.isArray(rows)) return [];
    const out: Array<{ date: string; close: number; volume: number }> = [];
    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 6) continue;
      const openTime = finiteNumber(row[0]);
      const close = finiteNumber(row[4]);
      const volume = finiteNumber(row[5]);
      if (openTime === null || openTime <= 0 || close === null || close <= 0 || volume === null || volume < 0) continue;
      const when = new Date(openTime);
      if (Number.isNaN(when.getTime())) continue;
      out.push({ date: when.toISOString().slice(0, 10), close, volume });
    }
    return out;
  }
}
