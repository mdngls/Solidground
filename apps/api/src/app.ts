import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import { z } from "zod";
import type { TransformKind } from "@solid-ground/shared";
import { loadConfig, type Config } from "./config.js";
import { createCache } from "./services/cache.js";
import { PublicMarketData } from "./services/market.js";
import { nativeBalances, isPublicEvmAddress } from "./services/wallets.js";
import { transformUniverse } from "./engine/transforms.js";
import { correlate, leadLag } from "./engine/correlation.js";
import { ALGORITHMS, consensus } from "./engine/registry.js";
import { PaperAccount } from "./engine/paper.js";
import { createPool, dbHealthy } from "./db.js";
import { verifyJwt } from "./auth.js";

export async function buildApp(config: Config = loadConfig()) {
  const app = Fastify({ logger: { level: config.NODE_ENV === "production" ? "info" : "debug" } });
  await app.register(cors, { origin: config.CORS_ORIGINS.split(",").map((s) => s.trim()) });
  await app.register(rateLimit, { max: 300, timeWindow: "1 minute" });
  await app.register(websocket);
  const cache = await createCache(config.REDIS_URL);
  const market = new PublicMarketData(cache, config.MARKET_CACHE_TTL_SECONDS);
  const pool = createPool(config.DATABASE_URL);
  const paper = new PaperAccount();

  app.get("/health", async () => ({ ok: true, service: "solid-ground-api", at: new Date().toISOString() }));
  app.get("/ready", async (_req, reply) => {
    const db = await dbHealthy(pool);
    return reply.code(config.DATABASE_URL && !db ? 503 : 200).send({ ok: true, database: db ? "up" : "not-configured-or-down" });
  });

  // Auth scaffold: user-scoped routes fail closed. Without a configured
  // JWT_SECRET they are unavailable (503), never open; with one, a valid
  // bearer JWT is required (401 otherwise).
  app.addHook("preHandler", async (req, reply) => {
    const path = req.url.split("?")[0];
    if (path !== "/api/me" && !path.startsWith("/api/me/")) return;
    if (!config.JWT_SECRET) return reply.code(503).send({ error: "auth_not_configured", message: "Authentication is not configured" });
    const match = /^Bearer ([^ ]+)$/.exec(req.headers.authorization ?? "");
    if (!match || !verifyJwt(match[1], config.JWT_SECRET)) return reply.code(401).send({ error: "unauthorized", message: "Valid bearer token required" });
  });

  app.get("/api/me", async (req) => {
    const token = /^Bearer ([^ ]+)$/.exec(req.headers.authorization ?? "")?.[1] ?? "";
    const payload = config.JWT_SECRET ? verifyJwt(token, config.JWT_SECRET) : null;
    return { authenticated: true, subject: typeof payload?.sub === "string" ? payload.sub : null };
  });

  app.get("/api/quotes", async (req) => {
    const q = z.object({ symbols: z.string().default("HBAR,BTC,ETH") }).parse(req.query);
    return { quotes: await market.quotes(q.symbols.split(",").map((s) => s.trim().toUpperCase()).slice(0, 50)) };
  });

  app.post("/api/correlations", async (req, reply) => {
    const body = z.object({
      symbols: z.array(z.string()).min(2).max(50), days: z.number().int().min(20).max(1000).default(180),
      transform: z.enum(["price", "returns", "logReturns", "priceShare", "volumeShare", "dollarVolumeShare", "clrPriceShare", "clrVolumeShare", "clrDollarVolumeShare"]).default("logReturns"),
      focus: z.string().optional(), control: z.string().optional(),
    }).parse(req.body);
    const prices: Record<string, number[]> = {}, volumes: Record<string, number[]> = {};
    for (const s of body.symbols) {
      const h = await market.history(s.toUpperCase(), body.days);
      prices[s] = h.map((x) => x.close); volumes[s] = h.map((x) => x.volume);
    }
    const usable = body.symbols.filter((s) => prices[s].length >= 20);
    if (usable.length < 2) return reply.code(422).send({ error: "insufficient_history", message: "Need at least two symbols with 20+ days of history from the configured provider" });
    const series = transformUniverse(prices, volumes, body.transform as TransformKind);
    const focus = body.focus && usable.includes(body.focus) ? body.focus : usable[0];
    const control = body.control && usable.includes(body.control) ? { symbol: body.control, series: series[body.control] } : undefined;
    return {
      focus, transform: body.transform,
      results: usable.filter((s) => s !== focus).map((s) => correlate(focus, s, series[focus], series[s], body.transform as TransformKind, control)),
      leadLagVsFocus: Object.fromEntries(usable.filter((s) => s !== focus).map((s) => [s, leadLag(series[focus], series[s], 5)])),
    };
  });

  app.get("/api/algorithms", async () => ({ algorithms: ALGORITHMS }));
  app.post("/api/algorithms/consensus", async (req) => {
    const body = z.object({
      signals: z.array(z.object({ algorithmId: z.string(), symbol: z.string(), score: z.number().min(-1).max(1), label: z.string(), asOf: z.string() })),
      weights: z.record(z.number()).optional(),
    }).parse(req.body);
    return consensus(body.signals, body.weights);
  });

  app.post("/api/paper/orders", async (req, reply) => {
    const order = z.object({ symbol: z.string().min(1), side: z.enum(["buy", "sell"]), quantity: z.number().finite().positive(), price: z.number().finite().positive(), feeBps: z.number().finite().min(0).max(1000).optional(), slippageBps: z.number().finite().min(0).max(1000).optional() }).parse(req.body);
    try { return { ...paper.execute(order), paperOnly: true }; }
    catch (e) { return reply.code(422).send({ error: "paper_order_rejected", message: e instanceof Error ? e.message : "rejected" }); }
  });
  app.get("/api/paper/account", async () => ({ cash: paper.cash, positions: [...paper.positions.values()], log: paper.log.slice(-100), paperOnly: true }));

  // Read-only public wallet portfolio. Public addresses only — keys never enter this system.
  app.get("/api/wallets/:address", async (req, reply) => {
    const { address } = z.object({ address: z.string() }).parse(req.params);
    if (!isPublicEvmAddress(address)) return reply.code(400).send({ error: "invalid_address", message: "Expected a public EVM address (0x + 40 hex). Never send a private key." });
    return { address, chains: await nativeBalances(address), readOnly: true };
  });

  // Live feed hub: clients subscribe to symbols; server polls provider and pushes updates.
  // For true streaming, connect provider websockets (e.g. Binance miniTicker/depth) here.
  app.get("/ws/feed", { websocket: true }, (socket) => {
    let symbols = ["HBAR", "BTC", "ETH"];
    const timer = setInterval(async () => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ type: "quotes", quotes: await market.quotes(symbols) }));
    }, 5000);
    socket.on("message", (raw: Buffer) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; symbols?: string[] };
        if (msg.type === "subscribe" && Array.isArray(msg.symbols)) symbols = msg.symbols.slice(0, 50).map((s) => s.toUpperCase());
      } catch { /* ignore malformed frames */ }
    });
    socket.on("close", () => clearInterval(timer));
    socket.send(JSON.stringify({ type: "hello", message: "Solid Ground live feed hub", symbols }));
  });

  return app;
}
