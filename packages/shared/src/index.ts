export type AssetKind = "company" | "token";
export interface Asset { symbol: string; name: string; kind: AssetKind; rank?: number; }
export interface Quote {
  symbol: string; price: number; volume24h?: number; change24hPct?: number;
  source: string; asOf: string; state: "LIVE" | "DELAYED" | "STALE" | "MARKET_CLOSED" | "NO_DATA";
}
export type TransformKind = "price" | "returns" | "logReturns" | "priceShare" | "volumeShare" | "dollarVolumeShare" | "clrPriceShare" | "clrVolumeShare" | "clrDollarVolumeShare";
export interface CorrelationResult {
  a: string; b: string; transform: TransformKind; window: number;
  coefficient: number; percent: number; sampleSize: number;
  ci95?: [number, number]; partialControllingFor?: string; partialCoefficient?: number;
}
export interface AlgorithmDefinition {
  id: string; name: string; description: string;
  inputs: string[]; outputs: string[]; parameters: Record<string, number | string | boolean>;
  relations: Array<{ to: string; kind: "confirms" | "contradicts" | "leads" | "lags" | "hedges" }>;
}
export interface AlgorithmSignal { algorithmId: string; symbol: string; score: number; label: string; asOf: string; }
export interface PaperOrder { symbol: string; side: "buy" | "sell"; quantity: number; price: number; feeBps?: number; slippageBps?: number; }
export interface PublicWallet { address: string; label?: string; } // public address only — never a private key
export interface ApiError { error: string; message: string; }
