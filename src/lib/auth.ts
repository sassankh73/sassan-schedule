import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from "./session";

/** Admin password hash: one changed in the dashboard (DB) wins over the env var. */
export async function currentPasswordHash(): Promise<string | null> {
  const sql = await db();
  const rows = await sql<{ value: string }[]>`
    select value from app_settings where key = 'admin_password_hash'`;
  if (rows[0]?.value) return rows[0].value;
  const env = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (!env) return null;
  // Accept raw bcrypt ("$2a$...") or base64-encoded (avoids "$" escaping in .env files)
  return env.startsWith("$2") ? env : Buffer.from(env, "base64").toString("utf8");
}

export function adminUsername(): string {
  return (process.env.ADMIN_USERNAME || "sassan").trim().toLowerCase();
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

export async function login(username: string, password: string): Promise<"ok" | "invalid" | "limited" | "unconfigured"> {
  const ip = await clientIp();
  if (!(await rateLimit("login", ip, 8, 15))) return "limited";
  const hash = await currentPasswordHash();
  if (!hash) return "unconfigured";
  const userOk = safeEqual(username.trim().toLowerCase(), adminUsername());
  const passOk = await bcrypt.compare(password, hash);
  if (!userOk || !passOk) return "invalid";
  const token = await signSession(fingerprint(hash));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
  return "ok";
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Server-side check for every admin page and action. */
export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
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
  const token = await signSession(fingerprint(newHash));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
  return null;
}
