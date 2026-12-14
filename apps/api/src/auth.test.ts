import { createHmac } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { signJwt, verifyJwt } from "./auth.js";
import { buildApp } from "./app.js";
import type { Config } from "./config.js";

const SECRET = "test-secret-at-least-32-characters-long";
const b64 = (s: string) => Buffer.from(s).toString("base64url");
function craft(header: unknown, payload: unknown, secret = SECRET): string {
  const head = b64(typeof header === "string" ? header : JSON.stringify(header));
  const body = b64(typeof payload === "string" ? payload : JSON.stringify(payload));
  const sig = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}
const future = () => Math.floor(Date.now() / 1000) + 3600;

describe("verifyJwt fails closed", () => {
  it("accepts a valid token", () => {
    expect(verifyJwt(signJwt({ sub: "user-1" }, SECRET), SECRET)?.sub).toBe("user-1");
  });
  it("rejects an invalid signature", () => {
    const token = signJwt({ sub: "user-1" }, SECRET);
    const [head, body] = token.split(".");
    expect(verifyJwt(`${head}.${body}.${"A".repeat(43)}`, SECRET)).toBeNull();
    expect(verifyJwt(token, "a-different-secret-that-is-also-long")).toBeNull();
  });
  it("rejects a tampered payload", () => {
    const token = signJwt({ sub: "user-1" }, SECRET);
    const [head, , sig] = token.split(".");
    expect(verifyJwt(`${head}.${b64(JSON.stringify({ sub: "admin", exp: future() }))}.${sig}`, SECRET)).toBeNull();
  });
  it("rejects expired tokens", () => {
    expect(verifyJwt(craft({ alg: "HS256", typ: "JWT" }, { sub: "u", exp: Math.floor(Date.now() / 1000) - 10 }), SECRET)).toBeNull();
    expect(verifyJwt(signJwt({ sub: "u" }, SECRET, 1), SECRET)).not.toBeNull();
  });
  it("rejects missing or non-numeric expiry", () => {
    expect(verifyJwt(craft({ alg: "HS256" }, { sub: "u" }), SECRET)).toBeNull();
    expect(verifyJwt(craft({ alg: "HS256" }, { sub: "u", exp: "tomorrow" }), SECRET)).toBeNull();
  });
  it("rejects malformed payloads without throwing", () => {
    expect(verifyJwt(craft({ alg: "HS256" }, "not json at all"), SECRET)).toBeNull();
    expect(verifyJwt(craft({ alg: "HS256" }, [1, 2, 3]), SECRET)).toBeNull();
    expect(verifyJwt(craft("not json", { exp: future() }), SECRET)).toBeNull();
    expect(verifyJwt("", SECRET)).toBeNull();
    expect(verifyJwt("only.two", SECRET)).toBeNull();
    expect(verifyJwt("a.b.c.d", SECRET)).toBeNull();
    expect(verifyJwt("!!!.@@@.###", SECRET)).toBeNull();
    expect(verifyJwt(signJwt({ sub: "u" }, SECRET), "")).toBeNull();
  });
  it("rejects wrong-algorithm tokens, including alg none", () => {
    expect(verifyJwt(craft({ alg: "none" }, { sub: "u", exp: future() }), SECRET)).toBeNull();
    expect(verifyJwt(craft({ alg: "HS512" }, { sub: "u", exp: future() }), SECRET)).toBeNull();
    const noneToken = `${b64(JSON.stringify({ alg: "none", typ: "JWT" }))}.${b64(JSON.stringify({ sub: "u", exp: future() }))}.`;
    expect(verifyJwt(noneToken, SECRET)).toBeNull();
  });
  it("rejects tokens not yet valid", () => {
    expect(verifyJwt(craft({ alg: "HS256" }, { exp: future(), nbf: future() + 600 }), SECRET)).toBeNull();
  });
  it("signJwt refuses empty secrets and non-positive lifetimes", () => {
    expect(() => signJwt({ sub: "u" }, "")).toThrow();
    expect(() => signJwt({ sub: "u" }, SECRET, 0)).toThrow();
    expect(() => signJwt({ sub: "u" }, SECRET, Number.NaN)).toThrow();
  });
});

describe("protected routes fail closed", () => {
  const base: Config = {
    NODE_ENV: "test", API_PORT: 4000, API_HOST: "127.0.0.1",
    CORS_ORIGINS: "http://localhost:5173", LIVE_TRADING_ENABLED: false, LIVE_TRADING_CONFIRMATION: "", MARKET_CACHE_TTL_SECONDS: 30,
  };
  const apps: Array<Awaited<ReturnType<typeof buildApp>>> = [];
  afterAll(async () => { await Promise.all(apps.map((a) => a.close())); });

  it("returns 503 when no JWT secret is configured, even with a token", async () => {
    const app = await buildApp(base); apps.push(app);
    expect((await app.inject({ url: "/api/me" })).statusCode).toBe(503);
    const withToken = await app.inject({ url: "/api/me", headers: { authorization: `Bearer ${signJwt({ sub: "u" }, SECRET)}` } });
    expect(withToken.statusCode).toBe(503);
  });
  it("returns 401 for missing, malformed, invalid-signature, and expired tokens", async () => {
    const app = await buildApp({ ...base, JWT_SECRET: SECRET }); apps.push(app);
    expect((await app.inject({ url: "/api/me" })).statusCode).toBe(401);
    expect((await app.inject({ url: "/api/me", headers: { authorization: "Bearer garbage" } })).statusCode).toBe(401);
    expect((await app.inject({ url: "/api/me", headers: { authorization: signJwt({ sub: "u" }, SECRET) } })).statusCode).toBe(401);
    const forged = craft({ alg: "HS256" }, { sub: "u", exp: future() }, "attacker-secret-attacker-secret-12");
    expect((await app.inject({ url: "/api/me", headers: { authorization: `Bearer ${forged}` } })).statusCode).toBe(401);
    const expired = craft({ alg: "HS256" }, { sub: "u", exp: Math.floor(Date.now() / 1000) - 60 });
    expect((await app.inject({ url: "/api/me", headers: { authorization: `Bearer ${expired}` } })).statusCode).toBe(401);
  });
  it("allows a valid token and leaves public routes open", async () => {
    const app = await buildApp({ ...base, JWT_SECRET: SECRET }); apps.push(app);
    const ok = await app.inject({ url: "/api/me", headers: { authorization: `Bearer ${signJwt({ sub: "user-9" }, SECRET)}` } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ authenticated: true, subject: "user-9" });
    expect((await app.inject({ url: "/health" })).statusCode).toBe(200);
  });
});
