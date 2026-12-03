import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import type { Mandate } from "../policy";
import type { Invoice, Payout, Receipt } from "../types";

export type Desk = {
  id: string;
  createdAt: string;
  ownerKeyHash: string;
  agentKeyHash: string;
  mandate: Mandate;
  invoices: Invoice[];
  payouts: Payout[];
  receipts: Receipt[];
  rev: number;
};

function dataDir() {
  if (process.env.RAILS_DESK_DATA_DIR) return process.env.RAILS_DESK_DATA_DIR;
  // Vercel's deployment filesystem is read-only. /tmp is writable on each instance.
  if (process.env.VERCEL) return "/tmp/celo-rails-desk";
  return path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "desks");
}

const redisUrl = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const redisToken = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
let redisBroken = false;
const useRedis = () => !redisBroken && Boolean(redisUrl() && redisToken());
const deskKey = (id: string) => `celo-rails-desk:desk:${id}`;
const keyIndex = (hash: string) => `celo-rails-desk:key:${hash}`;

type RedisValue = string | number | null | RedisValue[];
async function redis(command: (string | number)[]): Promise<RedisValue> {
  const res = await fetch(redisUrl(), {
    method: "POST",
    headers: { Authorization: `Bearer ${redisToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) {
    redisBroken = true;
    throw new Error(`Storage error (${res.status}).`);
  }
  const body = (await res.json()) as { result?: RedisValue; error?: string };
  if (body.error) {
    redisBroken = true;
    throw new Error(`Storage error (${body.error}).`);
  }
  return body.result ?? null;
}

export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const newId = (p: string) => `${p}_${crypto.randomBytes(8).toString("hex")}`;
export const newKey = (p: string) => `${p}_${crypto.randomBytes(24).toString("base64url")}`;

function file(id: string) {
  if (!/^desk_[0-9a-f]{16}$/.test(id)) throw new Error("bad desk id");
  return path.join(dataDir(), `${id}.json`);
}

export async function loadDesk(id: string): Promise<Desk | null> {
  if (useRedis()) {
    try {
      const raw = await redis(["GET", deskKey(id)]);
      if (typeof raw !== "string" || !raw) return null;
      return JSON.parse(raw) as Desk;
    } catch {
      redisBroken = true;
    }
  }
  try {
    return JSON.parse(await fs.readFile(file(id), "utf8")) as Desk;
  } catch {
    return null;
  }
}

async function save(d: Desk) {
  const raw = JSON.stringify(d);
  if (useRedis()) {
    try {
      await redis(["SET", deskKey(d.id), raw]);
      await redis(["SET", keyIndex(d.ownerKeyHash), d.id]);
      await redis(["SET", keyIndex(d.agentKeyHash), d.id]);
      return;
    } catch {
      redisBroken = true;
    }
  }
  const dir = dataDir();
  await fs.mkdir(dir, { recursive: true });
  const tmp = file(d.id) + "." + crypto.randomBytes(4).toString("hex") + ".tmp";
  await fs.writeFile(tmp, raw);
  await fs.rename(tmp, file(d.id));
}

const locks = new Map<string, Promise<unknown>>();

/** Serialised read-modify-write per desk (one server process). */
export async function withDesk<T>(id: string, fn: (d: Desk) => Promise<T> | T): Promise<T> {
  const prev = locks.get(id) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => (release = r));
  const chained = prev.then(() => mine);
  locks.set(id, chained);
  await prev.catch(() => {});
  try {
    const d = await loadDesk(id);
    if (!d) throw new HttpError(404, "Desk not found.");
    const out = await fn(d);
    d.rev += 1;
    await save(d);
    return out;
  } finally {
    release();
    if (locks.get(id) === chained) locks.delete(id);
  }
}

export async function createDeskFile(d: Desk) {
  await save(d);
}

/** Lookup by key hash: scans the folder (fine for a local, single-team desk). */
export async function findDeskByKey(key: string): Promise<{ desk: Desk; role: "owner" | "agent" } | null> {
  const h = sha256(key);
  if (useRedis()) {
    try {
      const id = await redis(["GET", keyIndex(h)]);
      if (typeof id !== "string" || !id) return null;
      const d = await loadDesk(id);
      if (!d) return null;
      if (d.ownerKeyHash === h) return { desk: d, role: "owner" };
      if (d.agentKeyHash === h) return { desk: d, role: "agent" };
      return null;
    } catch {
      redisBroken = true;
    }
  }
  let names: string[] = [];
  try {
    names = await fs.readdir(/*turbopackIgnore: true*/ dataDir());
  } catch {
    return null;
  }
  for (const n of names) {
    if (!n.endsWith(".json")) continue;
    const d = await loadDesk(n.replace(/\.json$/, ""));
    if (!d) continue;
    if (d.ownerKeyHash === h) return { desk: d, role: "owner" };
    if (d.agentKeyHash === h) return { desk: d, role: "agent" };
  }
  return null;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/* ------------------------------------------------------------------ */
/* Sealed snapshots: keeps a desk alive across serverless instances    */
/* when no shared store works. The browser holds an encrypted, signed  */
/* copy of its own desk and sends it back; the server only accepts a   */
/* copy it sealed itself, whose key hashes match the caller's key.     */
/* ------------------------------------------------------------------ */

export type StorageKind = "redis" | "file" | "instance_tmp";

export function storageKind(): StorageKind {
  if (useRedis()) return "redis";
  return process.env.VERCEL && !process.env.RAILS_DESK_DATA_DIR ? "instance_tmp" : "file";
}

function sealKey(): Buffer | null {
  const secret = process.env.DESK_SEAL_SECRET || process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
  if (!secret) {
    // Local dev only: a per-process key (snapshots stop working on restart, files still do).
    if (process.env.VERCEL) return null;
    return devKey;
  }
  return crypto.createHash("sha256").update("celo-rails-desk:seal:v1:" + secret).digest();
}
const devKey = crypto.randomBytes(32);

export function sealDesk(d: Desk): string | null {
  const k = sealKey();
  if (!k) return null;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", k, iv);
  const body = Buffer.concat([c.update(zlib.deflateRawSync(JSON.stringify(d))), c.final()]);
  return "v1." + Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

export function unsealDesk(s: string): Desk | null {
  const k = sealKey();
  if (!k || !s.startsWith("v1.") || s.length > 200_000) return null;
  try {
    const raw = Buffer.from(s.slice(3), "base64url");
    const d = crypto.createDecipheriv("aes-256-gcm", k, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const plain = Buffer.concat([d.update(raw.subarray(28)), d.final()]);
    return JSON.parse(zlib.inflateRawSync(plain).toString("utf8")) as Desk;
  } catch {
    return null;
  }
}

/** Restore a desk from the caller's sealed copy when this instance has an older or no copy. */
export async function restoreFromSnapshot(snapshot: string, key: string): Promise<{ desk: Desk; role: "owner" | "agent" } | null> {
  const d = unsealDesk(snapshot);
  if (!d) return null;
  const h = sha256(key);
  const role = d.ownerKeyHash === h ? "owner" : d.agentKeyHash === h ? "agent" : null;
  if (!role) return null;
  const local = await loadDesk(d.id);
  if (local && local.rev >= d.rev) return { desk: local, role };
  await save(d);
  return { desk: d, role };
}
