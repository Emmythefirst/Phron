import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { db, touchWallet } from "./db/db.ts";

const SESSION_TTL_S = 7 * 24 * 3600;
const NONCE_TTL_MS = 10 * 60 * 1000;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET must be set to a long random string");
  return s;
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function signSession(address: string, now = Date.now()): string {
  const payload = b64u(JSON.stringify({ a: address, exp: Math.floor(now / 1000) + SESSION_TTL_S }));
  const mac = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${payload}.${mac}`;
}

export function readSession(token: string, now = Date.now()): string | null {
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return null;
  const want = createHmac("sha256", secret()).update(payload).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const { a, exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof a === "string" && exp > now / 1000 ? a : null;
  } catch {
    return null;
  }
}

export function signInMessage(address: string, nonce: string, issuedAt: string): string {
  return [
    "Phron wants you to sign in with your Solana wallet.",
    `Address: ${address}`,
    `Nonce: ${nonce}`,
    `Issued: ${issuedAt}`,
    "Signing only proves you own this wallet. It does not move funds or give Phron any access.",
  ].join("\n");
}

export async function createNonce(address: string) {
  const nonce = randomBytes(16).toString("hex");
  const issuedAt = new Date().toISOString();
  const message = signInMessage(address, nonce, issuedAt);
  await db().query("DELETE FROM auth_nonces WHERE expires_at < now()");
  await db().query("INSERT INTO auth_nonces(nonce,address,message,expires_at) VALUES ($1,$2,$3,$4)", [
    nonce, address, message, new Date(Date.now() + NONCE_TTL_MS),
  ]);
  return { nonce, message };
}

/** Accepts a base58 or base64 signature. Returns a session token on success, null otherwise. */
export async function verifySignIn(address: string, nonce: string, signature: string): Promise<string | null> {
  const { rows } = await db().query(
    "DELETE FROM auth_nonces WHERE nonce=$1 AND address=$2 AND expires_at > now() RETURNING message", // single use
    [nonce, address],
  );
  if (!rows[0]) return null;
  let sig: Uint8Array;
  let pub: Uint8Array;
  try {
    pub = bs58.decode(address);
    sig = /^[1-9A-HJ-NP-Za-km-z]+$/.test(signature) && signature.length > 80 ? bs58.decode(signature) : Buffer.from(signature, "base64");
  } catch {
    return null;
  }
  if (pub.length !== 32 || sig.length !== 64) return null;
  const ok = nacl.sign.detached.verify(new TextEncoder().encode(rows[0].message), sig, pub);
  if (!ok) return null;
  await touchWallet(address);
  return signSession(address);
}

declare module "express-serve-static-core" {
  interface Request {
    wallet?: string;
  }
}

/** Requires a valid session whose wallet equals :address. */
export function requireOwner(req: Request, res: Response, next: NextFunction) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? "");
  const who = m ? readSession(m[1]) : null;
  if (!who) return res.status(401).json({ error: "Sign in with your wallet to do this." });
  if (req.params.address && req.params.address !== who) return res.status(403).json({ error: "This is not your wallet." });
  req.wallet = who;
  next();
}
