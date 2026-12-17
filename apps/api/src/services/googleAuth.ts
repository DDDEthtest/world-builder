import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import * as jose from "jose";

const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

export type GoogleConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  webOrigin: string;
  sessionSecret: string;
};

export type GoogleIdClaims = {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
};

export function readGoogleConfig(): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI?.trim() || "http://localhost:8787/auth/google/callback";
  const webOrigin = process.env.WEB_ORIGIN?.trim() || "http://localhost:5173";
  const sessionSecret =
    process.env.SESSION_SECRET?.trim() || process.env.GOOGLE_CLIENT_SECRET?.trim() || "";

  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret, redirectUri, webOrigin, sessionSecret };
}

export function googleConfigured(): boolean {
  return readGoogleConfig() !== null;
}

function b64url(buf: Buffer | string): string {
  const b = typeof buf === "string" ? Buffer.from(buf) : buf;
  return b.toString("base64url");
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function verifySig(payload: string, sig: string, secret: string): boolean {
  const expected = sign(payload, secret);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Signed OAuth state carrying PKCE verifier (no server-side store). */
export function createOAuthState(secret: string, codeVerifier: string): string {
  const body = b64url(
    JSON.stringify({
      n: randomBytes(16).toString("hex"),
      exp: Date.now() + 10 * 60 * 1000,
      cv: codeVerifier,
    }),
  );
  return `${body}.${sign(body, secret)}`;
}

export function parseOAuthState(
  state: string,
  secret: string,
): { codeVerifier: string } | null {
  const [body, sig] = state.split(".");
  if (!body || !sig || !verifySig(body, sig, secret)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      exp?: number;
      cv?: string;
    };
    if (!parsed.exp || parsed.exp < Date.now() || !parsed.cv) return null;
    return { codeVerifier: parsed.cv };
  } catch {
    return null;
  }
}

export function createCodeVerifier(): string {
  return b64url(randomBytes(32));
}

export async function codeChallengeS256(verifier: string): Promise<string> {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(verifier).digest("base64url");
}

export function buildAuthorizeUrl(cfg: GoogleConfig, state: string, challenge: string): string {
  const u = new URL(GOOGLE_AUTH);
  u.searchParams.set("client_id", cfg.clientId);
  u.searchParams.set("redirect_uri", cfg.redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", "openid email profile");
  u.searchParams.set("state", state);
  u.searchParams.set("code_challenge", challenge);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("access_type", "online");
  u.searchParams.set("prompt", "select_account");
  return u.toString();
}

export async function exchangeCode(
  cfg: GoogleConfig,
  code: string,
  codeVerifier: string,
): Promise<{ id_token: string }> {
  const body = new URLSearchParams({
    code,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: cfg.redirectUri,
    grant_type: "authorization_code",
    code_verifier: codeVerifier,
  });
  const res = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`token_exchange_failed: ${text}`) as Error & { statusCode?: number };
    err.statusCode = 502;
    throw err;
  }
  const json = (await res.json()) as { id_token?: string };
  if (!json.id_token) {
    const err = new Error("missing_id_token") as Error & { statusCode?: number };
    err.statusCode = 502;
    throw err;
  }
  return { id_token: json.id_token };
}

const jwks = jose.createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export async function verifyIdToken(idToken: string, clientId: string): Promise<GoogleIdClaims> {
  const { payload } = await jose.jwtVerify(idToken, jwks, {
    issuer: GOOGLE_ISSUERS,
    audience: clientId,
  });

  const email = String(payload.email || "");
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  const sub = String(payload.sub || "");

  if (!sub || !email) {
    const err = new Error("invalid_id_token_claims") as Error & { statusCode?: number };
    err.statusCode = 401;
    throw err;
  }
  if (!emailVerified) {
    const err = new Error("email_not_verified") as Error & { statusCode?: number };
    err.statusCode = 401;
    throw err;
  }

  return {
    sub,
    email,
    email_verified: true,
    name: payload.name ? String(payload.name) : undefined,
  };
}

/** One-time session handoff token for the web client (no cookie session in pilot). */
export function mintAuthHandoff(
  secret: string,
  session: { userId: string; plotId: string; shareSlug: string; credits: number; created: boolean },
): string {
  const body = b64url(
    JSON.stringify({
      ...session,
      exp: Date.now() + 5 * 60 * 1000,
    }),
  );
  return `${body}.${sign(body, secret)}`;
}

export function consumeAuthHandoff(
  token: string,
  secret: string,
): { userId: string; plotId: string; shareSlug: string; credits: number; created: boolean } | null {
  const [body, sig] = token.split(".");
  if (!body || !sig || !verifySig(body, sig, secret)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      userId?: string;
      plotId?: string;
      shareSlug?: string;
      credits?: number;
      created?: boolean;
      exp?: number;
    };
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    if (!parsed.userId || !parsed.plotId || !parsed.shareSlug) return null;
    return {
      userId: parsed.userId,
      plotId: parsed.plotId,
      shareSlug: parsed.shareSlug,
      credits: Number(parsed.credits ?? 0),
      created: Boolean(parsed.created),
    };
  } catch {
    return null;
  }
}

export function webRedirect(
  webOrigin: string,
  opts: { authToken?: string; authError?: string; visitPlot?: string | null },
): string {
  const u = new URL(webOrigin.endsWith("/") ? webOrigin : `${webOrigin}/`);
  if (opts.authToken) u.searchParams.set("authToken", opts.authToken);
  if (opts.authError) u.searchParams.set("authError", opts.authError);
  if (opts.visitPlot) u.searchParams.set("plot", opts.visitPlot);
  return u.toString();
}
