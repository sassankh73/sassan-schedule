"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type Slot = { id: string; start: string; end: string };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function fmt(tz: string, opts: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...opts });
}

function ymKey(y: number, m: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}`;
}

export default function BookingWidget({ timeZone }: { timeZone: string }) {
  const router = useRouter();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [month, setMonth] = useState<{ y: number; m: number } | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [slotId, setSlotId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", meetingLink: "", message: "", website: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dayKeyFmt = useMemo(() => fmt(timeZone, { year: "numeric", month: "2-digit", day: "2-digit" }), [timeZone]);
  const timeFmt = useMemo(() => fmt(timeZone, { hour: "2-digit", minute: "2-digit", hour12: false }), [timeZone]);
  const toKey = useCallback((iso: string) => {
    const p = dayKeyFmt.formatToParts(new Date(iso));
    const g = (t: string) => p.find((x) => x.type === t)?.value;
    return `${g("year")}-${g("month")}-${g("day")}`;
  }, [dayKeyFmt]);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/availability", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load availability.");
      setSlots(json.slots);
      setLoadError(null);
      return json.slots as Slot[];
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load availability.");
      setSlots([]);
      return [];
    }
  }, []);

  useEffect(() => {
    load().then((s) => {
      const first = s[0];
      const base = first ? new Date(first.start) : new Date();
      const k = first ? toKey(first.start) : null;
      const [y, m] = (k ?? toKey(base.toISOString())).split("-").map(Number);
      setMonth({ y, m: m - 1 });
    });
  }, [load, toKey]);

  const byDay = useMemo(() => {
    const map = new Map<string, Slot[]>();
    for (const s of slots ?? []) {
      const k = toKey(s.start);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(s);
    }
    return map;
  }, [slots, toKey]);

  const today = toKey(new Date().toISOString());
  const selectedSlot = slots?.find((s) => s.id === slotId) ?? null;
  const daySlots = day ? byDay.get(day) ?? [] : [];

  const monthsWithSlots = useMemo(() => new Set([...byDay.keys()].map((k) => k.slice(0, 7))), [byDay]);
  const lastMonthKey = useMemo(() => [...monthsWithSlots].sort().pop() ?? null, [monthsWithSlots]);

  const grid = useMemo(() => {
    if (!month) return [];
    const first = new Date(Date.UTC(month.y, month.m, 1));
    const lead = (first.getUTCDay() + 6) % 7; // Monday first
    const days = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
    const cells: (string | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= days; d++) cells.push(`${ymKey(month.y, month.m)}-${String(d).padStart(2, "0")}`);
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [month]);

  function shiftMonth(delta: number) {
    if (!month) return;
    const d = new Date(Date.UTC(month.y, month.m + delta, 1));
    setMonth({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
  }

  const canPrev = month ? ymKey(month.y, month.m) > today.slice(0, 7) : false;
  const canNext = month && lastMonthKey ? ymKey(month.y, month.m) < lastMonthKey : false;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!slotId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotId, ...form }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Something went wrong. Please try again.");
        if (res.status === 409) {
          setSlotId(null);
          await load();
        }
        setSubmitting(false);
        return;
      }
      router.push(`/booking/${json.ref}`);
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  }

  const visitorTz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : timeZone;
  const tzName = timeZone.split("/").pop()?.replace(/_/g, " ");

  if (slots === null || !month) {
    return (
      <div className="card p-10 text-center text-sm text-slate-500" aria-busy="true">
        Loading available times…
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Step 1: date */}
      <section className="card p-4 sm:p-6" aria-labelledby="step-date">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="step-date" className="flex items-center gap-2 whitespace-nowrap text-sm font-semibold text-slate-900">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-50 text-xs text-brand-700">1</span>
            Choose a date
          </h2>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => shiftMonth(-1)} disabled={!canPrev} aria-label="Previous month"
              className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30">
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor"><path d="M12.7 4.3a1 1 0 0 1 0 1.4L8.4 10l4.3 4.3a1 1 0 1 1-1.4 1.4l-5-5a1 1 0 0 1 0-1.4l5-5a1 1 0 0 1 1.4 0Z" /></svg>
            </button>
            <div className="min-w-[7.5rem] text-center text-sm font-semibold text-slate-800 sm:min-w-[8.5rem]">
              {fmt("UTC", { month: "long", year: "numeric" }).format(new Date(Date.UTC(month.y, month.m, 1)))}
            </div>
            <button type="button" onClick={() => shiftMonth(1)} disabled={!canNext} aria-label="Next month"
              className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30">
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor"><path d="M7.3 15.7a1 1 0 0 1 0-1.4L11.6 10 7.3 5.7a1 1 0 0 1 1.4-1.4l5 5a1 1 0 0 1 0 1.4l-5 5a1 1 0 0 1-1.4 0Z" /></svg>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w) => (
            <div key={w} className="pb-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">{w}</div>
          ))}
          {grid.map((k, i) => {
            if (!k) return <div key={`e${i}`} />;
            const has = byDay.has(k);
            const sel = k === day;
            const isToday = k === today;
            return (
              <button
                key={k}
                type="button"
                disabled={!has}
                onClick={() => { setDay(k); setSlotId(null); setError(null); }}
                aria-pressed={sel}
                aria-label={`${k}${has ? `, ${byDay.get(k)!.length} times available` : ", unavailable"}`}
                className={[
                  "relative aspect-square rounded-xl text-sm transition sm:text-[15px]",
                  sel
                    ? "bg-brand-600 font-semibold text-white shadow-sm"
                    : has
                      ? "bg-brand-50 font-semibold text-brand-700 hover:bg-brand-100"
                      : "text-slate-300",
                  isToday && !sel ? "ring-1 ring-slate-300" : "",
                ].join(" ")}
              >
                {Number(k.slice(8))}
                {has && !sel && <span className="absolute bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-brand-500" />}
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-xs text-slate-500">
          Highlighted dates have free times. All times are shown in {tzName} time.
        </p>
        {loadError && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{loadError}</p>}
        {!loadError && slots.length === 0 && (
          <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            There are no available times right now. Please check back soon.
          </p>
        )}
      </section>

      {/* Step 2 & 3 */}
      <section className="card p-4 sm:p-6" aria-labelledby="step-time">
        {!day ? (
          <div className="flex h-full min-h-56 flex-col items-center justify-center text-center">
            <h2 id="step-time" className="text-sm font-semibold text-slate-900">Select a date to see available times</h2>
            <p className="mt-1 text-sm text-slate-500">Only times that are free are shown.</p>
          </div>
        ) : (
          <>
            <h2 id="step-time" className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-50 text-xs text-brand-700">2</span>
              Choose a time
            </h2>
            <p className="mb-4 pl-8 text-sm text-slate-500">
              {fmt("UTC", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${day}T12:00:00Z`))}
            </p>
            {daySlots.length === 0 ? (
              <p className="text-sm text-slate-500">No times left on this date.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {daySlots.map((s) => {
                  const sel = s.id === slotId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => { setSlotId(s.id); setError(null); }}
                      aria-pressed={sel}
                      className={[
                        "rounded-lg border px-3 py-2.5 text-sm font-semibold tabular-nums",
                        sel
                          ? "border-brand-600 bg-brand-600 text-white"
                          : "border-brand-200 bg-white text-brand-700 hover:border-brand-500 hover:bg-brand-50",
                      ].join(" ")}
                    >
                      {timeFmt.format(new Date(s.start))}–{timeFmt.format(new Date(s.end))}
                    </button>
                  );
                })}
              </div>
            )}

            {selectedSlot && (
              <form onSubmit={submit} className="mt-6 border-t border-slate-100 pt-5" noValidate={false}>
                <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-50 text-xs text-brand-700">3</span>
                  Your details
                </h3>
                <div className="space-y-4">
                  <div>
                    <label className="label" htmlFor="name">Name</label>
                    <input id="name" className="input" required minLength={2} maxLength={120} autoComplete="name"
                      value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div>
                    <label className="label" htmlFor="email">Email</label>
                    <input id="email" type="email" className="input" required maxLength={200} autoComplete="email"
                      value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                  <div>
                    <label className="label" htmlFor="meetingLink">Meeting link</label>
                    <input id="meetingLink" type="url" className="input" required maxLength={1000} inputMode="url"
                      placeholder="https://teams.microsoft.com/… · meet.google.com/… · zoom.us/…"
                      value={form.meetingLink} onChange={(e) => setForm({ ...form, meetingLink: e.target.value })} />
                  </div>
                  <div>
                    <label className="label" htmlFor="message">
                      Message <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <textarea id="message" rows={2} className="input" maxLength={1000}
                      value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
                  </div>
                  <div className="hidden" aria-hidden="true">
                    <label>Website<input tabIndex={-1} autoComplete="off" value={form.website}
                      onChange={(e) => setForm({ ...form, website: e.target.value })} /></label>
                  </div>
                </div>

                <div className="mt-5 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-700">
                  <div className="font-semibold text-slate-900">
                    {fmt(timeZone, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(selectedSlot.start))}
                  </div>
                  <div className="tabular-nums">
                    {timeFmt.format(new Date(selectedSlot.start))}–{timeFmt.format(new Date(selectedSlot.end))} ({tzName} time)
                    {visitorTz && visitorTz !== timeZone && (
                      <span className="block text-xs text-slate-500">
                        Your local time:{" "}
                        {fmt(visitorTz, { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(selectedSlot.start))}
                      </span>
                    )}
                  </div>
                </div>

                {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

                <button type="submit" disabled={submitting} className="btn-primary mt-5 w-full py-3 text-[15px]">
                  {submitting ? "Confirming…" : "Confirm appointment"}
                </button>
              </form>
            )}
            {!selectedSlot && error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          </>
        )}
      </section>
    </div>
  );
}
