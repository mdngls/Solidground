# Solid Ground — HBAR Regime Lab

Correlations, relational algorithms, live feed, and paper trading — with an
easily downloadable customer app. This repo is the production foundation:
a solid backend plus a PWA/native-wrapped client. Feature parity with the
original Muse artifact is being ported module by module (see Roadmap).

> **Paper/research first. Non-custodial always.** Private keys and seed phrases
> never enter this system. Signing, if ever needed, happens only inside the
> user's own wallet or hardware device. See [SECURITY.md](SECURITY.md).

## Architecture

```
apps/
  web/    Customer app: installable PWA (offline shell) + Capacitor Android/iOS wrappers
  api/    Backend: TypeScript + Fastify, REST + WebSocket live-feed hub
packages/
  shared/ Shared types/contracts between web and api
```

**Backend (`apps/api`)**

- Fastify with structured logging, CORS allowlist, rate limiting, env validation (zod)
- `/health`, `/ready`; JWT auth scaffold for user-scoped routes (swap in OIDC before launch)
- Market-data service interface with caching (memory, or Redis via `REDIS_URL`);
  free public sources wired (Binance public REST), company quotes plug in behind the same interface
- Correlation/relational engine: share transforms (price / volume / dollar-volume),
  **CLR centred log-ratio** shares (removes sum-to-100% closure bias), correlation %,
  Fisher confidence intervals, partial correlation controlling for BTC/market,
  lead/lag, split-half stability
- Algorithm registry: each algorithm declares inputs, outputs, parameters and
  relations (confirms / contradicts / leads / lags / hedges); weighted consensus
- Paper-trading engine with fees + slippage modelling (simulation only)
- Read-only public wallet portfolio (public addresses only)
- Postgres schema/migrations: users, watchlists, drawings, algorithm state,
  paper log, alerts, public wallet addresses, signal snapshots
- Docker + docker-compose (api / postgres / redis)

**Customer app (`apps/web`)**

- Installable PWA: manifest, icons, service-worker offline shell, install prompt
- Capacitor config for downloadable Android (APK/AAB) and iOS (TestFlight/App Store) builds
- Live quotes wired to the API; freshness always labelled LIVE / DELAYED / STALE / MARKET CLOSED

## Quick start

```bash
cp .env.example .env        # set JWT_SECRET (32+ chars)
npm install
npm run build
npm run dev:api             # API on http://localhost:4000
npm run dev:web             # Web on http://localhost:5173
npm test                    # engine unit tests
```

Or the whole backend stack:

```bash
docker compose up --build   # api + postgres (migrations auto-run) + redis
```

## Downloadable app paths

| Path | How a customer gets it |
|---|---|
| PWA install | Open the deployed web app → Install / Add to Home Screen |
| Android | GitHub Actions `android.yml` → installable APK artifact; AAB for Play Store with signing secrets |
| iOS | Capacitor + Xcode on macOS → TestFlight → App Store (Apple Developer account required) |

Details: [docs/DOWNLOADABLE-APP.md](docs/DOWNLOADABLE-APP.md) ·
Deployment: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

## API sketch

```
GET  /health                         GET  /ready
GET  /api/quotes?symbols=HBAR,BTC    POST /api/correlations
GET  /api/algorithms                 POST /api/algorithms/consensus
POST /api/paper/orders               GET  /api/paper/account
GET  /api/wallets/:publicAddress     WS   /ws/feed
```

## Roadmap (porting the Muse artifact)

1. Top-20 companies + top-20 tokens universe, HBAR anchor, ranking snapshots
2. Correlations hub: heatmap, pair workspace (spread z-score, hedge ratio,
   regime-split, breakdown flags, clusters), connected to graph/alerts/watchlists
3. Drawing studio: trend/ray/channel/Fibonacci/shapes/brush/highlighter/text,
   anchored to date+price, saved per asset
4. Universal search (Cmd/Ctrl+K) across assets, indicators, algorithms, lists
5. Order book depth + volume profile (POC / value area), honest unavailable states
6. Relations graph UI + plain-language graph queries
7. Accounts, saved layouts, relational alerts (correlation-breakdown notifications)
8. Licensed company market data; streaming provider websockets in the feed hub

## Status

Foundation/scaffold: runnable monorepo, tested engine math, CI, release and
Android workflows. Not yet a full port of every artifact feature, and not
financial advice. Correlation is not causation.
