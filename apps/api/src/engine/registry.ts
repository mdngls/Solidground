import type { AlgorithmDefinition, AlgorithmSignal } from "@solid-ground/shared";
/** Relational algorithm registry: every algorithm declares inputs, outputs and how it
 *  relates to the others, so consensus/conflict can be computed transparently. */
export const ALGORITHMS: AlgorithmDefinition[] = [
  { id: "regime-trader", name: "HBAR Regime Trader", description: "Trend/regime state machine with fee checks before any paper trade.", inputs: ["HBAR price", "volatility", "fees"], outputs: ["regime", "signal"], parameters: { fastEma: 12, slowEma: 48 }, relations: [{ to: "momentum", kind: "confirms" }, { to: "mean-reversion", kind: "contradicts" }] },
  { id: "principia", name: "Principia Staking & Fees", description: "Staking yield vs realistic trading fees/slippage simulator.", inputs: ["stakingApr", "fees", "slippage"], outputs: ["netYield"], parameters: { stakingAprPct: 4 }, relations: [{ to: "regime-trader", kind: "hedges" }] },
  { id: "momentum", name: "Momentum", description: "Return persistence over selectable lookbacks.", inputs: ["returns"], outputs: ["signal"], parameters: { lookbackDays: 30 }, relations: [{ to: "regime-trader", kind: "confirms" }] },
  { id: "mean-reversion", name: "Mean Reversion", description: "Z-score stretch vs rolling mean; spread reversion for correlated pairs.", inputs: ["price", "spreadZScore"], outputs: ["signal"], parameters: { zEntry: 2 }, relations: [{ to: "momentum", kind: "contradicts" }] },
  { id: "correlation-breakdown", name: "Correlation Breakdown", description: "Flags pairs whose rolling correlation moved sharply vs their own history.", inputs: ["rollingCorrelation"], outputs: ["alert"], parameters: { thresholdPct: 30 }, relations: [{ to: "regime-trader", kind: "leads" }] },
  { id: "share-flow", name: "Share-of-Whole Flow", description: "Price/volume/dollar-volume share and CLR share momentum across the universe.", inputs: ["clrDollarVolumeShare"], outputs: ["signal"], parameters: { windowDays: 20 }, relations: [{ to: "momentum", kind: "leads" }] },
];
export function consensus(signals: AlgorithmSignal[], weights: Record<string, number> = {}): { score: number; agreeing: string[]; conflicting: string[] } {
  let num = 0, den = 0;
  for (const s of signals) { const w = weights[s.algorithmId] ?? 1; num += s.score * w; den += w; }
  const score = den ? num / den : 0;
  return {
    score,
    agreeing: signals.filter((s) => Math.sign(s.score) === Math.sign(score) && s.score !== 0).map((s) => s.algorithmId),
    conflicting: signals.filter((s) => Math.sign(s.score) !== Math.sign(score) && s.score !== 0).map((s) => s.algorithmId),
  };
}
