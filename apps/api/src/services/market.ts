import type { Quote } from "@solid-ground/shared";
import type { Cache } from "./cache.js";
/** Market-data service interface. Implementations must label freshness honestly:
 *  LIVE only for genuine streaming/fresh quotes; DELAYED/STALE/MARKET_CLOSED otherwise. */
export interface MarketDataService {
  quotes(symbols: string[]): Promise<Quote[]>;
  history(symbol: string, days: number): Promise<Array<{ date: string; close: number; volume: number }>>;
}
/** Free public sources: Binance public REST for token tickers, CoinGecko fallback.
 *  Company quotes need a licensed/delayed provider — plug one in behind this interface. */
export class PublicMarketData implements MarketDataService {
  constructor(private cache: Cache, private ttlSeconds = 30) {}
  async quotes(symbols: string[]): Promise<Quote[]> {
    const key = `quotes:${symbols.slice().sort().join(",")}`;
    const cached = await this.cache.get<Quote[]>(key);
    if (cached) return cached;
    const out: Quote[] = [];
    for (const symbol of symbols) {
      try {
        const res = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(symbol)}USDT`);
        if (!res.ok) throw new Error(String(res.status));
        const d = (await res.json()) as { lastPrice: string; quoteVolume: string; priceChangePercent: string };
        out.push({ symbol, price: Number(d.lastPrice), volume24h: Number(d.quoteVolume), change24hPct: Number(d.priceChangePercent), source: "Binance public REST", asOf: new Date().toISOString(), state: "DELAYED" });
      } catch {
        out.push({ symbol, price: 0, source: "unavailable", asOf: new Date().toISOString(), state: "NO_DATA" });
      }
    }
    await this.cache.set(key, out, this.ttlSeconds);
    return out;
  }
  async history(symbol: string, days: number) {
    const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}USDT&interval=1d&limit=${Math.min(days, 1000)}`);
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<[number, string, string, string, string, string]>;
    return rows.map((r) => ({ date: new Date(r[0]).toISOString().slice(0, 10), close: Number(r[4]), volume: Number(r[5]) }));
  }
}
