import Link from "next/link";
import { notFound } from "next/navigation";
import { Brand } from "@/components/Brand";
import CopyButton from "@/components/CopyButton";
import { bookingByRef } from "@/lib/data";
import { hm, longDate, minutesBetween, tzLabel } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function BookingPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const b = await bookingByRef(ref);
  if (!b) notFound();
  const cancelled = b.status === "cancelled";

  return (
    <div className="min-h-dvh">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center px-4 py-4 sm:px-6"><Brand /></div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-10 sm:py-14">
        <div className="card overflow-hidden">
          <div className={`px-6 py-7 text-center ${cancelled ? "bg-slate-100" : "bg-brand-600 text-white"}`}>
            <div className={`mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full ${cancelled ? "bg-white text-slate-500" : "bg-white/15"}`}>
              {cancelled ? (
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              )}
            </div>
            <h1 className={`text-xl font-semibold ${cancelled ? "text-slate-800" : ""}`}>
              {cancelled ? "This appointment was cancelled" : "Your appointment is confirmed"}
            </h1>
            {!cancelled && <p className="mt-1 text-sm text-white/80">Thank you, {b.name}. The time is reserved for you.</p>}
          </div>

          <dl className="divide-y divide-slate-100 px-6 text-sm">
            <div className="flex justify-between gap-4 py-3.5"><dt className="text-slate-500">Date</dt><dd className="text-right font-medium text-slate-900">{longDate(b.starts_at)}</dd></div>
            <div className="flex justify-between gap-4 py-3.5"><dt className="text-slate-500">Time</dt><dd className="text-right font-medium tabular-nums text-slate-900">{hm(b.starts_at)}–{hm(b.ends_at)} <span className="font-normal text-slate-500">({tzLabel()} time, {minutesBetween(b.starts_at, b.ends_at)} min)</span></dd></div>
            <div className="flex justify-between gap-4 py-3.5"><dt className="text-slate-500">Name</dt><dd className="text-right text-slate-900">{b.name}</dd></div>
            <div className="flex justify-between gap-4 py-3.5"><dt className="text-slate-500">Email</dt><dd className="break-all text-right text-slate-900">{b.email}</dd></div>
            <div className="py-3.5">
              <dt className="mb-1.5 text-slate-500">Meeting link</dt>
              <dd className="flex items-center gap-2">
                <a href={b.meeting_link} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-medium text-brand-600 hover:underline">{b.meeting_link}</a>
                <CopyButton text={b.meeting_link} />
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-3.5"><dt className="text-slate-500">Reference</dt><dd className="font-mono text-xs text-slate-600">{b.ref}</dd></div>
          </dl>

          <div className="flex flex-col gap-2 border-t border-slate-100 p-6 sm:flex-row">
            {!cancelled && (
              <a href={`/api/booking/${b.ref}/ics`} className="btn-primary flex-1">Add to calendar (.ics)</a>
            )}
            <Link href="/" className="btn-secondary flex-1">{cancelled ? "Book a new time" : "Back to calendar"}</Link>
          </div>
        </div>
        {!cancelled && (
          <p className="mt-5 text-center text-xs leading-relaxed text-slate-500">
            Save or bookmark this page — it is your confirmation. If you need to change the time, please contact Sassan.
          </p>
        )}
      </main>
    </div>
  );
}
