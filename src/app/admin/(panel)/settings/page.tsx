import { ActionForm, SubmitButton } from "@/components/admin/ActionForm";
import { adminUsername, requireAdmin } from "@/lib/auth";
import { emailEnabled } from "@/lib/email";
import { TZ } from "@/lib/time";
import { changePasswordAction } from "../../actions";

export default async function SettingsPage() {
  await requireAdmin();
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-5 sm:p-6">
        <h1 className="text-lg font-semibold text-slate-900">Change password</h1>
        <p className="mb-4 mt-1 text-sm text-slate-500">Signed in as <span className="font-medium text-slate-700">{await adminUsername()}</span>. Changing the password signs out all other sessions.</p>
        <ActionForm action={changePasswordAction} resetOnSuccess className="space-y-3">
          <div><label className="label" htmlFor="current">Current password</label><input id="current" name="current" type="password" className="input" required autoComplete="current-password" /></div>
          <div><label className="label" htmlFor="next">New password (min. 10 characters)</label><input id="next" name="next" type="password" className="input" required minLength={10} autoComplete="new-password" /></div>
          <div><label className="label" htmlFor="confirm">Repeat new password</label><input id="confirm" name="confirm" type="password" className="input" required minLength={10} autoComplete="new-password" /></div>
          <SubmitButton>Update password</SubmitButton>
        </ActionForm>
      </section>
      <section className="card p-5 text-sm sm:p-6">
        <h2 className="text-lg font-semibold text-slate-900">System</h2>
        <dl className="mt-3 divide-y divide-slate-100">
          <div className="flex justify-between py-2.5"><dt className="text-slate-500">Time zone</dt><dd className="font-medium">{TZ}</dd></div>
          <div className="flex justify-between py-2.5"><dt className="text-slate-500">Email notifications</dt><dd className="font-medium">{emailEnabled() ? "On (Resend)" : "Off"}</dd></div>
        </dl>
        {!emailEnabled() && (
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            Bookers always get an on-screen confirmation with a calendar file. To also send confirmation emails, add
            RESEND_API_KEY, EMAIL_FROM and (optionally) ADMIN_NOTIFY_EMAIL in Vercel → Settings → Environment Variables.
          </p>
        )}
      </section>
    </div>
  );
}
