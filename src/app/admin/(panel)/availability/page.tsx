import { requireAdmin } from "@/lib/auth";
import AddAvailabilityForm from "@/components/admin/AddAvailabilityForm";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/admin/ActionForm";
import { adminSlots, blockedDates, type AdminSlot } from "@/lib/data";
import { dayKey, hm, longDate, todayKey, tzLabel } from "@/lib/time";
import { blockDateAction, clearDayAction, deleteSlotAction, editSlotAction, toggleBlockAction } from "../../actions";

export default async function AvailabilityPage() {
  await requireAdmin();
  const [slots, blocked] = await Promise.all([adminSlots(), blockedDates()]);
  const today = todayKey();
  const blockedSet = new Map(blocked.map((b) => [b.day, b.note]));

  const byDay = new Map<string, AdminSlot[]>();
  for (const s of slots) {
    const k = dayKey(s.starts_at);
    if (k < today) continue;
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push(s);
  }
  const days = [...byDay.keys()].sort();
  const byMonth = new Map<string, string[]>();
  for (const d of days) {
    const m = d.slice(0, 7);
    if (!byMonth.has(m)) byMonth.set(m, []);
    byMonth.get(m)!.push(d);
  }
  const blockedOnly = blocked.filter((b) => !byDay.has(b.day) && b.day >= today);

  return (
    <div className="space-y-8">
      <section className="card p-5 sm:p-6">
        <h1 className="text-lg font-semibold text-slate-900">Add availability</h1>
        <p className="mb-5 mt-1 text-sm text-slate-500">
          Publish free times for one date, or repeat them over weeks or months. Times are in {tzLabel()} time.
          Overlapping slots are skipped automatically.
        </p>
        <AddAvailabilityForm today={today} />
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-slate-900">Mark a date as unavailable</h2>
        <p className="mb-4 mt-1 text-sm text-slate-500">Hides every slot on that date from the public calendar (existing bookings stay).</p>
        <ActionForm action={blockDateAction} resetOnSuccess className="flex flex-wrap items-end gap-2">
          <div>
            <label className="label" htmlFor="bday">Date</label>
            <input id="bday" name="day" type="date" min={today} className="input" required />
          </div>
          <div className="min-w-48 flex-1">
            <label className="label" htmlFor="bnote">Private note <span className="font-normal text-slate-400">(optional, only you see it)</span></label>
            <input id="bnote" name="note" className="input" maxLength={200} />
          </div>
          <SubmitButton className="btn-secondary">Mark unavailable</SubmitButton>
        </ActionForm>
        {blockedOnly.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {blockedOnly.map((b) => (
              <li key={b.day} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 py-1 pl-3 pr-1 text-sm">
                <span>{longDate(`${b.day}T12:00:00Z`)}{b.note ? <span className="text-slate-400"> · {b.note}</span> : null}</span>
                <form action={toggleBlockAction}>
                  <input type="hidden" name="day" value={b.day} />
                  <button className="rounded px-2 py-0.5 text-xs text-slate-500 hover:bg-white hover:text-slate-800">Remove</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Your published times</h2>
        {days.length === 0 ? (
          <div className="card p-8 text-center text-sm text-slate-500">No upcoming availability yet. Add some above.</div>
        ) : (
          <div className="space-y-6">
            {[...byMonth.entries()].map(([m, mdays]) => (
              <div key={m}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T12:00:00Z`))}
                </h3>
                <ul className="space-y-2">
                  {mdays.map((d) => {
                    const list = byDay.get(d)!;
                    const isBlocked = blockedSet.has(d);
                    const openCount = list.filter((s) => !s.booking_id).length;
                    return (
                      <li key={d} className={`card p-4 ${isBlocked ? "border-dashed bg-slate-50" : ""}`}>
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm font-semibold text-slate-900">
                            {longDate(`${d}T12:00:00Z`)}
                            {isBlocked && <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">Unavailable — hidden</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <form action={toggleBlockAction}>
                              <input type="hidden" name="day" value={d} />
                              <input type="hidden" name="block" value={isBlocked ? "0" : "1"} />
                              <button className="btn-secondary btn-sm">{isBlocked ? "Make available again" : "Mark unavailable"}</button>
                            </form>
                            {openCount > 0 && (
                              <form action={clearDayAction}>
                                <input type="hidden" name="day" value={d} />
                                <ConfirmSubmit label="Remove open slots" confirmLabel={`Remove ${openCount}?`} />
                              </form>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {list.map((s) => (
                            <SlotChip key={s.id} s={s} day={d} />
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function SlotChip({ s, day }: { s: AdminSlot; day: string }) {
  const label = `${hm(s.starts_at)}–${hm(s.ends_at)}`;
  if (s.booking_id) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-sm tabular-nums text-emerald-800" title="Booked">
        {label} <span className="text-xs font-medium">· {s.booking_name}</span>
      </span>
    );
  }
  return (
    <details className="relative">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-lg border border-brand-200 bg-white px-2.5 py-1.5 text-sm font-medium tabular-nums text-brand-700 hover:bg-brand-50">
        {label}
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 opacity-60" fill="currentColor"><path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" /></svg>
      </summary>
      <div className="absolute z-10 mt-1 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
        <ActionForm action={editSlotAction} className="space-y-2">
          <input type="hidden" name="id" value={s.id} />
          <input type="date" name="day" defaultValue={day} className="input" aria-label="Date" required />
          <div className="flex items-center gap-1.5">
            <input type="time" name="from" defaultValue={hm(s.starts_at)} className="input" aria-label="From" required step={300} />
            <span className="text-slate-400">–</span>
            <input type="time" name="to" defaultValue={hm(s.ends_at)} className="input" aria-label="To" required step={300} />
          </div>
          <SubmitButton className="btn-primary btn-sm w-full">Save changes</SubmitButton>
        </ActionForm>
        <form action={deleteSlotAction} className="mt-2">
          <input type="hidden" name="id" value={s.id} />
          <button className="btn-danger btn-sm w-full">Delete this slot</button>
        </form>
      </div>
    </details>
  );
}
