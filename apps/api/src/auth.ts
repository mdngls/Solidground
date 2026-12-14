import { createHmac, timingSafeEqual } from "node:crypto";
/** Minimal JWT (HS256) auth scaffold. Replace/extend with your identity provider
 *  (e.g. OIDC) before public launch. Secrets come from env only — never commit them.
 *  Verification fails closed: any malformed, unsigned, wrong-algorithm, or
 *  expired token returns null rather than throwing or being accepted. */
const b64 = (s: string) => Buffer.from(s).toString("base64url");
const SEGMENT = /^[A-Za-z0-9_-]+$/;

function decodeJsonObject(segment: string): Record<string, unknown> | null {
  if (!SEGMENT.test(segment)) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function signJwt(payload: Record<string, unknown>, secret: string, ttlSeconds = 3600): string {
  if (!secret) throw new Error("JWT secret is required");
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) throw new Error("Token lifetime must be positive");
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds }));
  const sig = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}

export function verifyJwt(token: string, secret: string): Record<string, unknown> | null {
  if (!secret || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [head, body, sig] = parts;
  if (!head || !body || !sig || !SEGMENT.test(sig)) return null;

  const header = decodeJsonObject(head);
  if (!header || header.alg !== "HS256") return null;
  if (header.typ !== undefined && header.typ !== "JWT") return null;

  const expected = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;

  const payload = decodeJsonObject(body);
  if (!payload) return null;
  const now = Date.now() / 1000;
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp) || payload.exp <= now) return null;
  if (payload.nbf !== undefined && (typeof payload.nbf !== "number" || !Number.isFinite(payload.nbf) || payload.nbf > now)) return null;
  if (payload.iat !== undefined && (typeof payload.iat !== "number" || !Number.isFinite(payload.iat))) return null;
  return payload;
}
