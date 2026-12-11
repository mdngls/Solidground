import { createHmac, timingSafeEqual } from "node:crypto";
/** Minimal JWT (HS256) auth scaffold. Replace/extend with your identity provider
 *  (e.g. OIDC) before public launch. Secrets come from env only — never commit them. */
const b64 = (s: string) => Buffer.from(s).toString("base64url");
export function signJwt(payload: Record<string, unknown>, secret: string, ttlSeconds = 3600): string {
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds }));
  const sig = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}
export function verifyJwt(token: string, secret: string): Record<string, unknown> | null {
  const [head, body, sig] = token.split(".");
  if (!head || !body || !sig) return null;
  const expected = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as Record<string, unknown>;
  return typeof payload.exp === "number" && payload.exp > Date.now() / 1000 ? payload : null;
}
