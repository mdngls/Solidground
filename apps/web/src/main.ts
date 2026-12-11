import type { Quote } from "@solid-ground/shared";
/** Customer app shell (PWA + Capacitor). Feature modules port from the Muse artifact:
 *  top-20 companies/tokens, correlations hub, drawing tools, universal search,
 *  order book / volume profile, relations graph. This shell proves installability,
 *  offline behaviour, API + live-feed wiring, and the non-custodial security model. */
const API = import.meta.env.VITE_API_URL ?? "";
const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <style>
    body{margin:0;font-family:-apple-system,system-ui,sans-serif;background:#0b1220;color:#e5e7eb}
    main{max-width:880px;margin:0 auto;padding:24px}
    .card{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:20px;padding:20px;margin:16px 0;backdrop-filter:blur(12px)}
    button{background:#4ade80;color:#052e16;border:0;border-radius:999px;padding:12px 20px;font-weight:700;cursor:pointer}
    .muted{color:#9ca3af} table{width:100%;border-collapse:collapse} td,th{padding:8px;text-align:left;border-bottom:1px solid rgba(255,255,255,.08)}
  </style>
  <h1>Solid Ground</h1><p class="muted">HBAR Regime Lab — correlations, relational algorithms, live feed, paper trading.</p>
  <section class="card"><h2>Download / install</h2>
    <p>Install this app on your phone or desktop. It works offline for the shell and saved data; live prices need a connection and are labelled by freshness.</p>
    <button id="install" hidden>Install app</button>
    <p class="muted" id="install-hint">On iPhone: Share → Add to Home Screen. On Android/Chrome: use the Install button or browser menu.</p>
  </section>
  <section class="card"><h2>Live quotes</h2><div id="quotes" class="muted">Connecting…</div></section>
  <section class="card"><h2>Security</h2>
    <p>Non-custodial by design: private keys and seed phrases never enter Solid Ground — not the server, not browser storage, not chat.
    Any future real transaction is prepared unsigned, simulated, shown in plain language, and signed only inside your own wallet or hardware device.
    Default mode is read-only portfolio + paper trading.</p></section>`;
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
let deferred: Event & { prompt?: () => void } | null = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); deferred = e as typeof deferred;
  const btn = document.querySelector<HTMLButtonElement>("#install")!;
  btn.hidden = false; btn.onclick = () => deferred?.prompt?.();
});
async function loadQuotes() {
  const el = document.querySelector<HTMLDivElement>("#quotes")!;
  try {
    const res = await fetch(`${API}/api/quotes?symbols=HBAR,BTC,ETH`);
    const data = (await res.json()) as { quotes: Quote[] };
    el.innerHTML = `<table><tr><th>Symbol</th><th>Price</th><th>24h</th><th>State</th><th>Source</th></tr>${data.quotes.map((q) =>
      `<tr><td>${q.symbol}</td><td>${q.price ? q.price.toPrecision(6) : "—"}</td><td>${q.change24hPct?.toFixed(2) ?? "—"}%</td><td>${q.state}</td><td>${q.source}</td></tr>`).join("")}</table>`;
  } catch { el.textContent = "API offline — showing shell only. Start the backend (npm run dev:api) or set VITE_API_URL."; }
}
void loadQuotes();
