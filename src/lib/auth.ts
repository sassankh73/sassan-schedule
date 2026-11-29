import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from "./session";

async function setting(key: string): Promise<string | null> {
  const sql = await db();
  const rows = await sql<{ value: string }[]>`select value from app_settings where key = ${key}`;
  return rows[0]?.value ?? null;
}

/** Session signing secret: env var if set, otherwise generated once and kept in the database. */
async function sessionSecret(): Promise<string> {
  const env = process.env.SESSION_SECRET;
  if (env && env.length >= 32) return env;
  const sql = await db();
  await sql`
    insert into app_settings (key, value) values ('session_secret', ${randomBytes(32).toString("hex")})
    on conflict (key) do nothing`;
  return (await setting("session_secret"))!;
}

/** Admin password hash: set via the one-time setup page / settings (DB), or ADMIN_PASSWORD_HASH env. */
export async function currentPasswordHash(): Promise<string | null> {
  const db = await setting("admin_password_hash");
  if (db) return db;
  const env = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (!env) return null;
  return env.startsWith("$2") ? env : Buffer.from(env, "base64").toString("utf8");
}

export async function adminUsername(): Promise<string> {
  return ((await setting("admin_username")) || process.env.ADMIN_USERNAME || "sassan").trim().toLowerCase();
}

export async function isSetupDone(): Promise<boolean> {
  return !!(await currentPasswordHash());
}

function fingerprint(hash: string): string {
  return createHash("sha256").update(hash).digest("hex").slice(0, 16);
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "unknown").trim();
}

/** Simple DB-backed rate limiter. Returns true when the action is allowed. */
export async function rateLimit(bucket: string, key: string, max: number, windowMinutes: number) {
  const sql = await db();
  await sql`delete from rate_events where at < now() - interval '1 day'`;
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from rate_events
    where bucket = ${bucket} and key = ${key}
      and at > now() - make_interval(mins => ${windowMinutes})`;
  if (n >= max) return false;
  await sql`insert into rate_events (bucket, key) values (${bucket}, ${key})`;
  return true;
}

async function setSessionCookie(hash: string) {
  const token = await signSession(await sessionSecret(), fingerprint(hash));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
}

export async function login(username: string, password: string): Promise<"ok" | "invalid" | "limited" | "unconfigured"> {
  const ip = await clientIp();
  if (!(await rateLimit("login", ip, 8, 15))) return "limited";
  const hash = await currentPasswordHash();
  if (!hash) return "unconfigured";
  const userOk = safeEqual(username.trim().toLowerCase(), await adminUsername());
  const passOk = await bcrypt.compare(password, hash);
  if (!userOk || !passOk) return "invalid";
  await setSessionCookie(hash);
  return "ok";
}

/**
 * One-time setup: only succeeds while no admin password exists. The insert is
 * atomic (ON CONFLICT DO NOTHING), so the admin account can be claimed once only.
 */
export async function setupAdmin(username: string, password: string): Promise<string | null> {
  if (await isSetupDone()) return "Setup has already been completed.";
  const u = username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(u)) return "Username: 3–40 letters, numbers, dot, dash or underscore.";
  if (password.length < 10) return "Password must be at least 10 characters.";
  const hash = await bcrypt.hash(password, 12);
  const sql = await db();
  const claimed = await sql.begin(async (tx) => {
    const res = await tx`
      insert into app_settings (key, value) values ('admin_password_hash', ${hash})
      on conflict (key) do nothing returning key`;
    if (!res.length) return false;
    await tx`
      insert into app_settings (key, value) values ('admin_username', ${u})
      on conflict (key) do update set value = excluded.value, updated_at = now()`;
    return true;
  });
  if (!claimed) return "Setup has already been completed.";
  await setSessionCookie(hash);
  return null;
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Server-side check for every admin page and action. */
export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return false;
  const session = await verifySession(await sessionSecret(), token);
  if (!session) return false;
  const hash = await currentPasswordHash();
  // Changing the password invalidates every existing session.
  return !!hash && safeEqual(session.fp, fingerprint(hash));
}

export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

export async function changePassword(current: string, next: string): Promise<string | null> {
  const hash = await currentPasswordHash();
  if (!hash || !(await bcrypt.compare(current, hash))) return "Current password is incorrect.";
  if (next.length < 10) return "New password must be at least 10 characters.";
  const newHash = await bcrypt.hash(next, 12);
  const sql = await db();
  await sql`
    insert into app_settings (key, value) values ('admin_password_hash', ${newHash})
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
  await setSessionCookie(newHash);
  return null;
}
