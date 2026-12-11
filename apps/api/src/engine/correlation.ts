import type { CorrelationResult, TransformKind } from "@solid-ground/shared";
export function pearson(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 3) return 0;
  const ma = a.slice(0, n).reduce((x, y) => x + y, 0) / n;
  const mb = b.slice(0, n).reduce((x, y) => x + y, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { const xa = a[i] - ma, xb = b[i] - mb; num += xa * xb; da += xa * xa; db += xb * xb; }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
}
/** Fisher z 95% confidence interval for a correlation. */
export function fisherCi(r: number, n: number): [number, number] | undefined {
  if (n < 5 || Math.abs(r) >= 1) return undefined;
  const z = Math.atanh(r), se = 1 / Math.sqrt(n - 3);
  return [Math.tanh(z - 1.96 * se), Math.tanh(z + 1.96 * se)];
}
/** Partial correlation of a,b controlling for c — e.g. removing the common BTC/market factor. */
export function partialCorrelation(a: number[], b: number[], c: number[]): number {
  const rab = pearson(a, b), rac = pearson(a, c), rbc = pearson(b, c);
  const denom = Math.sqrt(Math.max(0, (1 - rac * rac) * (1 - rbc * rbc)));
  return denom > 0 ? (rab - rac * rbc) / denom : 0;
}
/** Correlation of a leading b by `lag` periods (positive lag: a moves first). */
export function leadLag(a: number[], b: number[], maxLag = 10): Array<{ lag: number; coefficient: number }> {
  const out = [];
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    const aa = lag >= 0 ? a.slice(0, a.length - lag) : a.slice(-lag);
    const bb = lag >= 0 ? b.slice(lag) : b.slice(0, b.length + lag);
    out.push({ lag, coefficient: pearson(aa, bb) });
  }
  return out;
}
export function correlate(aSym: string, bSym: string, a: number[], b: number[], transform: TransformKind, control?: { symbol: string; series: number[] }): CorrelationResult {
  const n = Math.min(a.length, b.length);
  const r = pearson(a.slice(-n), b.slice(-n));
  return {
    a: aSym, b: bSym, transform, window: n, coefficient: r, percent: Math.round(r * 1000) / 10,
    sampleSize: n, ci95: fisherCi(r, n),
    ...(control ? { partialControllingFor: control.symbol, partialCoefficient: partialCorrelation(a, b, control.series) } : {}),
  };
}
/** Split-half stability: correlation in first vs second half; small gap = stable relation. */
export function splitHalfStability(a: number[], b: number[]): { first: number; second: number; gap: number } {
  const n = Math.min(a.length, b.length), mid = Math.floor(n / 2);
  const first = pearson(a.slice(0, mid), b.slice(0, mid));
  const second = pearson(a.slice(mid, n), b.slice(mid, n));
  return { first, second, gap: Math.abs(first - second) };
}
