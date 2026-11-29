import "server-only";
import postgres, { type Sql } from "postgres";

declare global {
   
  var __sassanSql: Sql | undefined;
   
  var __sassanSchema: Promise<void> | undefined;
}

function connectionString(): string {
  const url =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING;
  if (!url) {
    throw new Error(
      "No database configured. Set DATABASE_URL (Neon/Supabase Postgres connection string)."
    );
  }
  return url;
}

function client(): Sql {
  if (!global.__sassanSql) {
    const url = connectionString();
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    global.__sassanSql = postgres(url, {
      max: process.env.NODE_ENV === "production" ? 3 : 5,
      idle_timeout: 20,
      connect_timeout: 15,
      prepare: false, // safe with poolers (Neon / Supabase PgBouncer)
      ssl: local ? false : "require",
      onnotice: () => {},
    });
  }
  return global.__sassanSql;
}

const SCHEMA = `
create table if not exists slots (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint slot_range check (ends_at > starts_at)
);
create unique index if not exists slots_starts_at_uniq on slots (starts_at);

create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  slot_id uuid not null references slots(id) on delete restrict,
  name text not null,
  email text not null,
  meeting_link text not null,
  message text,
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz
);
-- The core double-booking guard: at most ONE confirmed booking per slot,
-- enforced atomically by the database even under simultaneous requests.
create unique index if not exists bookings_one_confirmed_per_slot
  on bookings (slot_id) where status = 'confirmed';
create index if not exists bookings_status_idx on bookings (status);

create table if not exists blocked_dates (
  day date primary key,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists rate_events (
  id bigserial primary key,
  bucket text not null,
  key text not null,
  at timestamptz not null default now()
);
create index if not exists rate_events_lookup on rate_events (bucket, key, at);
`;

/** Returns the SQL client, creating tables on first use (idempotent). */
export async function db(): Promise<Sql> {
  const sql = client();
  if (!global.__sassanSchema) {
    global.__sassanSchema = sql
      .unsafe(SCHEMA)
      .then(() => undefined)
      .catch((err) => {
        global.__sassanSchema = undefined;
        throw err;
      });
  }
  await global.__sassanSchema;
  return sql;
}

export function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "23505";
}
