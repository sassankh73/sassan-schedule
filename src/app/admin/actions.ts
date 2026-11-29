"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { changePassword, login, logout, requireAdmin, setupAdmin } from "@/lib/auth";
import {
  blockDate, bookingById, cancelBooking, createSlots, deleteOpenSlotsOnDay, deleteSlot,
  rescheduleBooking, unblockDate, updateBookingDetails, updateSlot, type NewSlot,
} from "@/lib/data";
import { sendCancellationEmail, sendRescheduleEmail } from "@/lib/email";
import { eachDay, todayKey, weekdayOf, zonedToUtc } from "@/lib/time";
import { dayRegex, meetingLinkSchema, timeRegex } from "@/lib/validation";

export type ActionState = { ok: boolean; message: string; at?: number } | null;

const ok = (message: string): ActionState => ({ ok: true, message, at: Date.now() });
const fail = (message: string): ActionState => ({ ok: false, message, at: Date.now() });

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/");
}

// ---------- Auth ----------

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const username = String(fd.get("username") || "");
  const password = String(fd.get("password") || "");
  if (!username || !password) return fail("Enter your username and password.");
  const res = await login(username, password);
  if (res === "limited") return fail("Too many attempts. Please wait 15 minutes and try again.");
  if (res === "unconfigured") redirect("/admin/setup");
  if (res === "invalid") return fail("Incorrect username or password.");
  redirect("/admin");
}

export async function setupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const username = String(fd.get("username") || "");
  const password = String(fd.get("password") || "");
  if (password !== String(fd.get("confirm") || "")) return fail("The passwords do not match.");
  const err = await setupAdmin(username, password);
  if (err) return fail(err);
  redirect("/admin/availability");
}

export async function logoutAction() {
  await logout();
  redirect("/admin/login");
}

export async function changePasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const current = String(fd.get("current") || "");
  const next = String(fd.get("next") || "");
  const confirm = String(fd.get("confirm") || "");
  if (next !== confirm) return fail("The new passwords do not match.");
  const err = await changePassword(current, next);
  return err ? fail(err) : ok("Password changed. Other sessions have been signed out.");
}

// ---------- Availability ----------

export async function addAvailabilityAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const mode = String(fd.get("mode") || "single");
  const startDay = String(fd.get("date") || "");
  const endDay = mode === "range" ? String(fd.get("endDate") || "") : startDay;
  const weekdays = mode === "range" ? fd.getAll("weekday").map(Number) : [0, 1, 2, 3, 4, 5, 6];
  const duration = String(fd.get("duration") || "60");

  if (!dayRegex.test(startDay) || !dayRegex.test(endDay)) return fail("Please choose a valid date.");
  if (endDay < startDay) return fail("The end date must be after the start date.");
  if (startDay < todayKey()) return fail("Dates must be today or later.");
  if (!weekdays.length) return fail("Select at least one weekday.");

  const windows: { from: string; to: string }[] = [];
  const froms = fd.getAll("from").map(String);
  const tos = fd.getAll("to").map(String);
  froms.forEach((f, i) => {
    const t = tos[i];
    if (!f && !t) return;
    windows.push({ from: f, to: t });
  });
  if (!windows.length) return fail("Add at least one time window.");
  for (const w of windows) {
    if (!timeRegex.test(w.from) || !timeRegex.test(w.to)) return fail("Please enter times as HH:MM.");
    if (w.to <= w.from) return fail(`The window ${w.from}–${w.to} must end after it starts.`);
  }

  const days = eachDay(startDay, endDay).filter((d) => weekdays.includes(weekdayOf(d)));
  if (days.length > 400) return fail("Please choose a range of at most about 13 months.");

  const slots: NewSlot[] = [];
  const now = Date.now();
  for (const d of days) {
    for (const w of windows) {
      const wStart = zonedToUtc(d, w.from);
      const wEnd = zonedToUtc(d, w.to);
      if (duration === "window") {
        if (wStart.getTime() > now) slots.push({ start: wStart, end: wEnd });
        continue;
      }
      const mins = Number(duration);
      if (!Number.isFinite(mins) || mins < 15 || mins > 480) return fail("Invalid slot length.");
      for (let t = wStart.getTime(); t + mins * 60000 <= wEnd.getTime(); t += mins * 60000) {
        if (t > now) slots.push({ start: new Date(t), end: new Date(t + mins * 60000) });
      }
    }
  }
  if (!slots.length) return fail("No future time slots fit those settings.");
  if (slots.length > 3000) return fail("That would create too many slots at once (max 3000).");

  const { created, skipped } = await createSlots(slots);
  refresh();
  return ok(
    `Added ${created} time slot${created === 1 ? "" : "s"} across ${days.length} day${days.length === 1 ? "" : "s"}.` +
      (skipped ? ` ${skipped} skipped because they overlap existing slots.` : "")
  );
}

export async function editSlotAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = z.string().uuid().safeParse(fd.get("id"));
  const day = String(fd.get("day") || "");
  const from = String(fd.get("from") || "");
  const to = String(fd.get("to") || "");
  if (!id.success || !dayRegex.test(day) || !timeRegex.test(from) || !timeRegex.test(to)) return fail("Invalid input.");
  if (to <= from) return fail("End time must be after start time.");
  const err = await updateSlot(id.data, zonedToUtc(day, from), zonedToUtc(day, to));
  if (err) return fail(err);
  refresh();
  return ok("Slot updated.");
}

export async function deleteSlotAction(fd: FormData) {
  await requireAdmin();
  const id = z.string().uuid().safeParse(fd.get("id"));
  if (!id.success) return;
  await deleteSlot(id.data);
  refresh();
}

export async function clearDayAction(fd: FormData) {
  await requireAdmin();
  const day = String(fd.get("day") || "");
  if (!dayRegex.test(day)) return;
  await deleteOpenSlotsOnDay(day);
  refresh();
}

export async function blockDateAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const day = String(fd.get("day") || "");
  const note = String(fd.get("note") || "").trim().slice(0, 200) || null;
  if (!dayRegex.test(day)) return fail("Please choose a date.");
  await blockDate(day, note);
  refresh();
  return ok(`${day} is now marked as unavailable.`);
}

export async function toggleBlockAction(fd: FormData) {
  await requireAdmin();
  const day = String(fd.get("day") || "");
  if (!dayRegex.test(day)) return;
  if (fd.get("block") === "1") await blockDate(day, null);
  else await unblockDate(day);
  refresh();
}

// ---------- Appointments ----------

export async function cancelBookingAction(fd: FormData) {
  await requireAdmin();
  const id = z.string().uuid().safeParse(fd.get("id"));
  if (!id.success) return;
  const b = await cancelBooking(id.data);
  if (b && fd.get("notify") === "1") await sendCancellationEmail(b);
  refresh();
}

export async function rescheduleAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = z.string().uuid().safeParse(fd.get("id"));
  const slotId = z.string().uuid().safeParse(fd.get("slotId"));
  if (!id.success || !slotId.success) return fail("Choose a new time.");
  const err = await rescheduleBooking(id.data, slotId.data);
  if (err) return fail(err);
  const b = await bookingById(id.data);
  if (b && fd.get("notify") === "1") await sendRescheduleEmail(b);
  refresh();
  return ok("Appointment moved.");
}

export async function editBookingAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const schema = z.object({
    id: z.string().uuid(),
    name: z.string().trim().min(2, "Name is too short.").max(120),
    email: z.string().trim().toLowerCase().email("Invalid email."),
    meetingLink: meetingLinkSchema,
    message: z.string().trim().max(1000).optional(),
  });
  const p = schema.safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error.issues[0]?.message || "Invalid input.");
  await updateBookingDetails(p.data.id, { ...p.data, message: p.data.message || null });
  refresh();
  return ok("Appointment details saved.");
}
