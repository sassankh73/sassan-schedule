import "server-only";
import type { Booking } from "./data";
import { hm, longDate, tzLabel, minutesBetween } from "./time";

// Optional e-mail notifications via Resend (https://resend.com).
// If RESEND_API_KEY / EMAIL_FROM are not set, sending is skipped silently and the
// on-screen confirmation page (with calendar download) is the confirmation.

export function emailEnabled(): boolean {
  return !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

async function send(to: string, subject: string, text: string) {
  if (!emailEnabled()) return;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text }),
    });
    if (!res.ok) console.error("Email send failed", res.status, await res.text());
  } catch (err) {
    console.error("Email send error", err);
  }
}

function summary(b: Booking) {
  return [
    `Date: ${longDate(b.starts_at)}`,
    `Time: ${hm(b.starts_at)}–${hm(b.ends_at)} (${tzLabel()} time, ${minutesBetween(b.starts_at, b.ends_at)} min)`,
    `Meeting link: ${b.meeting_link}`,
  ].join("\n");
}

function siteUrl() {
  return (
    process.env.SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "")
  );
}

export async function sendBookingEmails(b: Booking) {
  const link = siteUrl() ? `\n\nBooking details: ${siteUrl()}/booking/${b.ref}` : "";
  await send(
    b.email,
    `Confirmed: consulting appointment on ${longDate(b.starts_at)} at ${hm(b.starts_at)}`,
    `Hello ${b.name},\n\nYour consulting appointment with Sassan is confirmed.\n\n${summary(b)}${link}\n\nBest regards,\nSassan Schedule`
  );
  if (process.env.ADMIN_NOTIFY_EMAIL) {
    await send(
      process.env.ADMIN_NOTIFY_EMAIL,
      `New booking: ${b.name} – ${longDate(b.starts_at)} ${hm(b.starts_at)}`,
      `New appointment booked.\n\nName: ${b.name}\nEmail: ${b.email}\n${summary(b)}${b.message ? `\nMessage: ${b.message}` : ""}`
    );
  }
}

export async function sendCancellationEmail(b: Booking) {
  await send(
    b.email,
    `Cancelled: consulting appointment on ${longDate(b.starts_at)} at ${hm(b.starts_at)}`,
    `Hello ${b.name},\n\nYour consulting appointment on ${longDate(b.starts_at)} at ${hm(b.starts_at)} (${tzLabel()} time) has been cancelled.\nPlease visit the scheduling page to choose a new time.${siteUrl() ? `\n\n${siteUrl()}` : ""}\n\nBest regards,\nSassan`
  );
}

export async function sendRescheduleEmail(b: Booking) {
  await send(
    b.email,
    `Updated: consulting appointment moved to ${longDate(b.starts_at)} at ${hm(b.starts_at)}`,
    `Hello ${b.name},\n\nYour consulting appointment has been moved to a new time.\n\n${summary(b)}${siteUrl() ? `\n\nBooking details: ${siteUrl()}/booking/${b.ref}` : ""}\n\nBest regards,\nSassan`
  );
}
