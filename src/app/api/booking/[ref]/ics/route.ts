import { bookingByRef } from "@/lib/data";

export const dynamic = "force-dynamic";

function icsDate(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function esc(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

export async function GET(_req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const b = await bookingByRef(ref);
  if (!b || b.status !== "confirmed") return new Response("Not found", { status: 404 });
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sassan Schedule//EN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${b.id}@sassan-schedule`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(new Date(b.starts_at))}`,
    `DTEND:${icsDate(new Date(b.ends_at))}`,
    `SUMMARY:${esc("Consulting appointment with Sassan")}`,
    `DESCRIPTION:${esc(`Meeting link: ${b.meeting_link}`)}`,
    `LOCATION:${esc(b.meeting_link)}`,
    `URL:${esc(b.meeting_link)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="sassan-appointment.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
