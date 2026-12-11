# Deployment

- **Local / single server:** `cp .env.example .env`, set `JWT_SECRET`, `docker compose up --build`.
  API on :4000, Postgres migrations auto-run on first boot, Redis for cache/feed fan-out.
- **Managed cloud:** API container to Fly.io/Render/Railway/ECS; Postgres to Neon/Supabase/RDS;
  Redis to Upstash/ElastiCache; web PWA to any static HTTPS host (Cloudflare Pages/Netlify/Vercel)
  with `VITE_API_URL` pointing at the API. Terminate TLS at the edge; set `CORS_ORIGINS` to the web origin.
- **Scaling the live feed:** run multiple API replicas behind a load balancer; move feed
  subscriptions to Redis pub/sub so any replica can push to any client.
- **Secrets:** environment/secret manager only. Rotate `JWT_SECRET`; never commit `.env`.
