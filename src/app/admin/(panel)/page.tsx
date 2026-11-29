import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import CopyButton from "@/components/CopyButton";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/admin/ActionForm";
import { adminSlots, pastAndCancelledBookings, upcomingBookings, type Booking } from "@/lib/data";
import { emailEnabled } from "@/lib/email";
import { hm, longDate, minutesBetween, shortDate, tzLabel } from "@/lib/time";
import { cancelBookingAction, editBookingAction, rescheduleAction } from "../actions";

export default async function AppointmentsPage() {
  await requireAdmin();
  const [upcoming, history, slots] = await Promise.all([
    upcomingBookings(),
    pastAndCancelledBookings(),
    adminSlots(),
  ]);
  const now = Date.now();
  const openSlots = slots.filter((s) => !s.booking_id && new Date(s.starts_at).getTime() > now);
  const mail = emailEnabled();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Upcoming appointments</h1>
          <p className="mt-1 text-sm text-slate-500">
            {upcoming.length} booked · {openSlots.length} open slot{openSlots.length === 1 ? "" : "s"} · times in {tzLabel()} time
          </p>
        </div>
        <Link href="/admin/availability" className="btn-primary btn-sm">+ Add availability</Link>
      </div>

      {upcoming.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500">
          No upcoming appointments yet. Once someone books, it will appear here.
        </div>
      ) : (
        <ul className="space-y-3">
          {upcoming.map((b) => (
            <BookingCard key={b.id} b={b} openSlots={openSlots} mail={mail} />
          ))}
        </ul>
      )}

      <details className="card p-4 sm:p-5">
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">
          Past & cancelled ({history.length})
        </summary>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Nothing here yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400">
                <tr><th className="py-2 pr-4">When</th><th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Email</th><th className="py-2">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((b) => (
                  <tr key={b.id}>
                    <td className="whitespace-nowrap py-2 pr-4 tabular-nums">{shortDate(b.starts_at)} {hm(b.starts_at)}</td>
                    <td className="py-2 pr-4">{b.name}</td>
                    <td className="py-2 pr-4 text-slate-500">{b.email}</td>
                    <td className="py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs ${b.status === "cancelled" ? "bg-slate-100 text-slate-600" : "bg-emerald-50 text-emerald-700"}`}>
                        {b.status === "cancelled" ? "Cancelled" : "Completed"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </div>
  );
}

function BookingCard({
  b, openSlots, mail,
}: {
  b: Booking;
  openSlots: { id: string; starts_at: Date; ends_at: Date }[];
  mail: boolean;
}) {
  return (
    <li className="card p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex shrink-0 items-center gap-3 sm:w-44 sm:flex-col sm:items-start sm:gap-0">
          <div className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-brand-700">
            {shortDate(b.starts_at)}
          </div>
          <div className="text-lg font-semibold tabular-nums text-slate-900 sm:mt-1.5">
            {hm(b.starts_at)}–{hm(b.ends_at)}
          </div>
          <div className="text-xs text-slate-400">{minutesBetween(b.starts_at, b.ends_at)} min</div>
        </div>
        <div className="min-w-0 flex-1 space-y-1.5 text-sm">
          <div className="font-semibold text-slate-900">{b.name}</div>
          <a href={`mailto:${b.email}`} className="block break-all text-brand-600 hover:underline">{b.email}</a>
          <div className="flex items-center gap-2 pt-1">
            <a href={b.meeting_link} target="_blank" rel="noopener noreferrer"
              className="min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-700 hover:border-brand-200">
              {b.meeting_link}
            </a>
            <CopyButton text={b.meeting_link} label="Copy link" />
          </div>
          {b.message && <p className="whitespace-pre-wrap rounded-lg bg-amber-50 px-2.5 py-1.5 text-slate-700">{b.message}</p>}
          <p className="text-xs text-slate-400">Booked {longDate(b.created_at)} · ref {b.ref}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-slate-100 pt-3">
        <details className="group">
          <summary className="btn-secondary btn-sm cursor-pointer list-none">Reschedule</summary>
          <ActionForm action={rescheduleAction} className="mt-2 w-72 max-w-full space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <input type="hidden" name="id" value={b.id} />
            <label className="label" htmlFor={`r-${b.id}`}>Move to open slot</label>
            {openSlots.length ? (
              <select id={`r-${b.id}`} name="slotId" className="input" required defaultValue="">
                <option value="" disabled>Select a time…</option>
                {openSlots.map((s) => (
                  <option key={s.id} value={s.id}>{shortDate(s.starts_at)} · {hm(s.starts_at)}–{hm(s.ends_at)}</option>
                ))}
              </select>
            ) : (
              <p className="text-xs text-slate-500">No open slots. Add availability first.</p>
            )}
            {mail && <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" name="notify" value="1" defaultChecked /> Email the new time</label>}
            <SubmitButton className="btn-primary btn-sm">Move appointment</SubmitButton>
          </ActionForm>
        </details>

        <details>
          <summary className="btn-secondary btn-sm cursor-pointer list-none">Edit details</summary>
          <ActionForm action={editBookingAction} className="mt-2 w-80 max-w-full space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <input type="hidden" name="id" value={b.id} />
            <input name="name" defaultValue={b.name} className="input" aria-label="Name" required />
            <input name="email" type="email" defaultValue={b.email} className="input" aria-label="Email" required />
            <input name="meetingLink" type="url" defaultValue={b.meeting_link} className="input" aria-label="Meeting link" required />
            <textarea name="message" defaultValue={b.message ?? ""} rows={2} className="input" aria-label="Message" />
            <SubmitButton className="btn-primary btn-sm">Save</SubmitButton>
          </ActionForm>
        </details>

        <form action={cancelBookingAction} className="ml-auto flex items-center gap-2">
          <input type="hidden" name="id" value={b.id} />
          {mail && <label className="flex items-center gap-1.5 text-xs text-slate-500"><input type="checkbox" name="notify" value="1" defaultChecked /> notify</label>}
          <ConfirmSubmit label="Cancel appointment" confirmLabel="Confirm cancel" />
        </form>
      </div>
    </li>
  );
}
