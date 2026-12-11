import type { TransformKind } from "@solid-ground/shared";
/** Series transforms. Share transforms express each asset as a slice of the tracked universe.
 *  CLR (centred log-ratio) removes the sum-to-100% closure bias of raw shares:
 *  clr_i = ln(share_i / geometricMean(all shares that day)). */
export function returns(series: number[], log = false): number[] {
  const out: number[] = [];
  for (let i = 1; i < series.length; i++) {
    const prev = series[i - 1], cur = series[i];
    out.push(prev > 0 && cur > 0 ? (log ? Math.log(cur / prev) : cur / prev - 1) : 0);
  }
  return out;
}
export function shares(values: number[]): number[] {
  const total = values.reduce((a, b) => a + Math.max(0, b), 0);
  return total > 0 ? values.map((v) => Math.max(0, v) / total) : values.map(() => 0);
}
export function clr(shareValues: number[]): number[] {
  const positive = shareValues.filter((v) => v > 0);
  if (!positive.length) return shareValues.map(() => 0);
  const geo = Math.exp(positive.reduce((a, v) => a + Math.log(v), 0) / positive.length);
  return shareValues.map((v) => (v > 0 ? Math.log(v / geo) : 0));
}
/** universe: symbol -> daily values aligned by index. Returns transformed series per symbol. */
export function transformUniverse(
  prices: Record<string, number[]>, volumes: Record<string, number[]>, kind: TransformKind,
): Record<string, number[]> {
  const symbols = Object.keys(prices);
  const days = Math.max(0, ...symbols.map((s) => prices[s].length));
  const perDay = (pick: (s: string, d: number) => number) => {
    const out: Record<string, number[]> = Object.fromEntries(symbols.map((s) => [s, []]));
    for (let d = 0; d < days; d++) {
      const raw = symbols.map((s) => pick(s, d));
      const sh = shares(raw);
      const values = kind.startsWith("clr") ? clr(sh) : sh;
      symbols.forEach((s, i) => out[s].push(values[i]));
    }
    return out;
  };
  switch (kind) {
    case "price": return prices;
    case "returns": return Object.fromEntries(symbols.map((s) => [s, returns(prices[s])]));
    case "logReturns": return Object.fromEntries(symbols.map((s) => [s, returns(prices[s], true)]));
    case "priceShare": case "clrPriceShare": return perDay((s, d) => prices[s][d] ?? 0);
    case "volumeShare": case "clrVolumeShare": return perDay((s, d) => volumes[s]?.[d] ?? 0);
    case "dollarVolumeShare": case "clrDollarVolumeShare":
      return perDay((s, d) => (prices[s][d] ?? 0) * (volumes[s]?.[d] ?? 0));
    default: return prices;
  }
}
