"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "./ActionForm";
import { addAvailabilityAction } from "@/app/admin/actions";

const DAYS = [
  { v: 1, l: "Mon" }, { v: 2, l: "Tue" }, { v: 3, l: "Wed" }, { v: 4, l: "Thu" },
  { v: 5, l: "Fri" }, { v: 6, l: "Sat" }, { v: 0, l: "Sun" },
];

export default function AddAvailabilityForm({ today }: { today: string }) {
  const [mode, setMode] = useState<"single" | "range">("single");
  const [windows, setWindows] = useState([{ k: 1, from: "09:00", to: "12:00" }]);

  return (
    <ActionForm action={addAvailabilityAction} className="space-y-5">
      <input type="hidden" name="mode" value={mode} />
      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-sm">
        {(["single", "range"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`rounded-md px-3 py-1.5 font-medium ${mode === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>
            {m === "single" ? "One date" : "Repeat over a period"}
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="date">{mode === "single" ? "Date" : "From date"}</label>
          <input id="date" name="date" type="date" min={today} defaultValue={today} className="input" required />
        </div>
        {mode === "range" && (
          <div>
            <label className="label" htmlFor="endDate">To date</label>
            <input id="endDate" name="endDate" type="date" min={today} className="input" required />
          </div>
        )}
      </div>

      {mode === "range" && (
        <fieldset>
          <legend className="label">On these weekdays</legend>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((d) => (
              <label key={d.v} className="cursor-pointer">
                <input type="checkbox" name="weekday" value={d.v} defaultChecked={d.v >= 1 && d.v <= 5} className="peer sr-only" />
                <span className="inline-block rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-600 peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand-200">
                  {d.l}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend className="label">Available hours</legend>
        <div className="space-y-2">
          {windows.map((w, i) => (
            <div key={w.k} className="flex items-center gap-2">
              <input type="time" name="from" defaultValue={w.from} className="input w-32" required aria-label="From" step={300} />
              <span className="text-slate-400">–</span>
              <input type="time" name="to" defaultValue={w.to} className="input w-32" required aria-label="To" step={300} />
              {windows.length > 1 && (
                <button type="button" onClick={() => setWindows(windows.filter((_, j) => j !== i))}
                  className="btn-secondary btn-sm" aria-label="Remove time window">Remove</button>
              )}
            </div>
          ))}
        </div>
        {windows.length < 6 && (
          <button type="button" className="mt-2 text-sm font-medium text-brand-600 hover:underline"
            onClick={() => setWindows([...windows, { k: Date.now(), from: "13:00", to: "17:00" }])}>
            + Add another time window
          </button>
        )}
      </fieldset>

      <div className="max-w-xs">
        <label className="label" htmlFor="duration">Appointment length</label>
        <select id="duration" name="duration" className="input" defaultValue="60">
          <option value="30">30 minutes</option>
          <option value="45">45 minutes</option>
          <option value="60">1 hour</option>
          <option value="90">1.5 hours</option>
          <option value="120">2 hours</option>
          <option value="window">One appointment per time window</option>
        </select>
        <p className="mt-1.5 text-xs text-slate-500">Each window is split into bookable slots of this length.</p>
      </div>

      <SubmitButton pendingText="Adding…">Add availability</SubmitButton>
    </ActionForm>
  );
}
