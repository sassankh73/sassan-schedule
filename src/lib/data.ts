import "server-only";
import { randomBytes } from "crypto";
import { db, isUniqueViolation } from "./db";
import { TZ } from "./time";

export type PublicSlot = { id: string; start: string; end: string };

export type AdminSlot = {
  id: string;
  starts_at: Date;
  ends_at: Date;
  booking_id: string | null;
  booking_name: string | null;
};

export type Booking = {
  id: string;
  ref: string;
  slot_id: string;
  name: string;
  email: string;
  meeting_link: string;
  message: string | null;
  status: "confirmed" | "cancelled";
  created_at: Date;
  cancelled_at: Date | null;
  starts_at: Date;
  ends_at: Date;
};

/** Public: only future, unbooked slots on non-blocked days. No personal data. */
export async function openSlots(): Promise<PublicSlot[]> {
  const sql = await db();
  const rows = await sql<{ id: string; starts_at: Date; ends_at: Date }[]>`
    select s.id, s.starts_at, s.ends_at
    from slots s
    where s.starts_at > now() + interval '15 minutes'
      and s.starts_at < now() + interval '13 months'
      and not exists (select 1 from bookings b where b.slot_id = s.id and b.status = 'confirmed')
      and not exists (select 1 from blocked_dates d where d.day = (s.starts_at at time zone ${TZ})::date)
    order by s.starts_at
    limit 3000`;
  return rows.map((r) => ({
    id: r.id,
    start: r.starts_at.toISOString(),
    end: r.ends_at.toISOString(),
  }));
}

function newRef(): string {
  // 12 chars, URL-safe, unguessable – used as the booking's private link
  return randomBytes(9).toString("base64url");
}

export type BookResult =
  | { ok: true; booking: Booking }
  | { ok: false; reason: "taken" | "unavailable" };

/**
 * Books a slot. Double bookings are impossible: the partial unique index
 * `bookings_one_confirmed_per_slot` makes the database reject a second
 * confirmed booking for the same slot, even when two requests arrive at the
 * same instant. The slot row is also locked (FOR UPDATE) for the duration.
 */
export async function bookSlot(input: {
  slotId: string;
  name: string;
  email: string;
  meetingLink: string;
  message?: string | null;
}): Promise<BookResult> {
  const sql = await db();
  try {
    return await sql.begin(async (tx) => {
      const slot = await tx<{ id: string; starts_at: Date; ends_at: Date }[]>`
        select s.id, s.starts_at, s.ends_at from slots s
        where s.id = ${input.slotId}
          and s.starts_at > now() + interval '15 minutes'
          and not exists (select 1 from blocked_dates d where d.day = (s.starts_at at time zone ${TZ})::date)
        for update`;
      if (!slot[0]) return { ok: false, reason: "unavailable" } as const;
      const taken = await tx`
        select 1 from bookings where slot_id = ${input.slotId} and status = 'confirmed'`;
      if (taken.length) return { ok: false, reason: "taken" } as const;
      const [b] = await tx<Booking[]>`
        insert into bookings (ref, slot_id, name, email, meeting_link, message)
        values (${newRef()}, ${input.slotId}, ${input.name}, ${input.email},
                ${input.meetingLink}, ${input.message || null})
        returning *, ${slot[0].starts_at.toISOString()}::timestamptz as starts_at,
                     ${slot[0].ends_at.toISOString()}::timestamptz as ends_at`;
      return { ok: true, booking: b } as const;
    });
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, reason: "taken" };
    if ((err as { code?: string }).code === "22P02") return { ok: false, reason: "unavailable" };
    throw err;
  }
}

export async function bookingByRef(ref: string): Promise<Booking | null> {
  if (!/^[A-Za-z0-9_-]{8,32}$/.test(ref)) return null;
  const sql = await db();
  const rows = await sql<Booking[]>`
    select b.*, s.starts_at, s.ends_at from bookings b join slots s on s.id = b.slot_id
    where b.ref = ${ref}`;
  return rows[0] ?? null;
}

export async function bookingById(id: string): Promise<Booking | null> {
  const sql = await db();
  const rows = await sql<Booking[]>`
    select b.*, s.starts_at, s.ends_at from bookings b join slots s on s.id = b.slot_id
    where b.id = ${id}`;
  return rows[0] ?? null;
}

// ---------- Admin queries ----------

export async function upcomingBookings(): Promise<Booking[]> {
  const sql = await db();
  return sql<Booking[]>`
    select b.*, s.starts_at, s.ends_at from bookings b join slots s on s.id = b.slot_id
    where b.status = 'confirmed' and s.ends_at > now()
    order by s.starts_at`;
}

export async function pastAndCancelledBookings(): Promise<Booking[]> {
  const sql = await db();
  return sql<Booking[]>`
    select b.*, s.starts_at, s.ends_at from bookings b join slots s on s.id = b.slot_id
    where b.status = 'cancelled' or s.ends_at <= now()
    order by s.starts_at desc
    limit 100`;
}

export async function adminSlots(): Promise<AdminSlot[]> {
  const sql = await db();
  return sql<AdminSlot[]>`
    select s.id, s.starts_at, s.ends_at, b.id as booking_id, b.name as booking_name
    from slots s
    left join bookings b on b.slot_id = s.id and b.status = 'confirmed'
    where s.ends_at > now() - interval '1 day'
    order by s.starts_at
    limit 5000`;
}

export async function blockedDates(): Promise<{ day: string; note: string | null }[]> {
  const sql = await db();
  return sql<{ day: string; note: string | null }[]>`
    select to_char(day, 'YYYY-MM-DD') as day, note from blocked_dates
    where day >= (now() at time zone ${TZ})::date - 1
    order by day`;
}

export type NewSlot = { start: Date; end: Date };

/** Inserts slots, skipping any that overlap an existing slot. */
export async function createSlots(slots: NewSlot[]): Promise<{ created: number; skipped: number }> {
  const sql = await db();
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(424242)`;
    let created = 0;
    let skipped = 0;
    for (const s of slots) {
      const res = await tx`
        insert into slots (starts_at, ends_at)
        select ${s.start.toISOString()}::timestamptz, ${s.end.toISOString()}::timestamptz
        where not exists (
          select 1 from slots x
          where x.starts_at < ${s.end.toISOString()}::timestamptz
            and x.ends_at > ${s.start.toISOString()}::timestamptz)
        returning id`;
      if (res.length) created++;
      else skipped++;
    }
    return { created, skipped };
  });
}

export async function updateSlot(id: string, start: Date, end: Date): Promise<string | null> {
  const sql = await db();
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(424242)`;
    const overlap = await tx`
      select 1 from slots x where x.id <> ${id}
        and x.starts_at < ${end.toISOString()}::timestamptz
        and x.ends_at > ${start.toISOString()}::timestamptz`;
    if (overlap.length) return "That time overlaps another slot.";
    const res = await tx`
      update slots set starts_at = ${start.toISOString()}::timestamptz,
                       ends_at = ${end.toISOString()}::timestamptz
      where id = ${id} returning id`;
    return res.length ? null : "Slot not found.";
  });
}

/** Deletes a slot only if it has no confirmed booking. Returns false if booked. */
export async function deleteSlot(id: string): Promise<boolean> {
  const sql = await db();
  return sql.begin(async (tx) => {
    const booked = await tx`
      select 1 from bookings where slot_id = ${id} and status = 'confirmed'`;
    if (booked.length) return false;
    // Only cancelled bookings can reference it now; remove that history with the slot.
    await tx`delete from bookings where slot_id = ${id} and status = 'cancelled'`;
    await tx`delete from slots where id = ${id}`;
    return true;
  });
}

export async function deleteOpenSlotsOnDay(day: string): Promise<number> {
  const sql = await db();
  return sql.begin(async (tx) => {
    const ids = await tx<{ id: string }[]>`
      select s.id from slots s
      where (s.starts_at at time zone ${TZ})::date = ${day}::date
        and not exists (select 1 from bookings b where b.slot_id = s.id and b.status = 'confirmed')`;
    if (!ids.length) return 0;
    const list = ids.map((r) => r.id);
    await tx`delete from bookings where slot_id = any(${list}::uuid[]) and status = 'cancelled'`;
    await tx`delete from slots where id = any(${list}::uuid[])`;
    return list.length;
  });
}

export async function blockDate(day: string, note: string | null) {
  const sql = await db();
  await sql`
    insert into blocked_dates (day, note) values (${day}::date, ${note})
    on conflict (day) do update set note = excluded.note`;
}

export async function unblockDate(day: string) {
  const sql = await db();
  await sql`delete from blocked_dates where day = ${day}::date`;
}

export async function cancelBooking(id: string): Promise<Booking | null> {
  const sql = await db();
  const res = await sql`
    update bookings set status = 'cancelled', cancelled_at = now(), updated_at = now()
    where id = ${id} and status = 'confirmed' returning id`;
  return res.length ? bookingById(id) : null;
}

export async function updateBookingDetails(
  id: string,
  d: { name: string; email: string; meetingLink: string; message: string | null }
) {
  const sql = await db();
  await sql`
    update bookings set name = ${d.name}, email = ${d.email}, meeting_link = ${d.meetingLink},
      message = ${d.message}, updated_at = now()
    where id = ${id}`;
}

/** Moves a confirmed booking to another open slot (atomic; old slot becomes free). */
export async function rescheduleBooking(id: string, newSlotId: string): Promise<string | null> {
  const sql = await db();
  try {
    return await sql.begin(async (tx) => {
      const slot = await tx`select id from slots where id = ${newSlotId} for update`;
      if (!slot.length) return "That slot no longer exists.";
      const res = await tx`
        update bookings set slot_id = ${newSlotId}, updated_at = now()
        where id = ${id} and status = 'confirmed' returning id`;
      return res.length ? null : "Booking not found or already cancelled.";
    });
  } catch (err) {
    if (isUniqueViolation(err)) return "That slot is already booked.";
    throw err;
  }
}
