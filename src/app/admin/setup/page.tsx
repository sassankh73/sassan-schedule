import { redirect } from "next/navigation";
import { Brand } from "@/components/Brand";
import { ActionForm, SubmitButton } from "@/components/admin/ActionForm";
import { setupAction } from "../actions";
import { isSetupDone } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up admin — Sassan Schedule" };

// One-time page: available only until the administrator account has been created.
export default async function SetupPage() {
  if (await isSetupDone()) redirect("/admin/login");
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center"><Brand /></div>
        <div className="card p-6">
          <h1 className="text-lg font-semibold text-slate-900">Create your admin account</h1>
          <p className="mt-1 text-sm text-slate-500">
            One-time setup. Choose the username and password you will use to manage your schedule.
            This page disappears once it is done.
          </p>
          <ActionForm action={setupAction} className="mt-5 space-y-4">
            <div>
              <label className="label" htmlFor="username">Username</label>
              <input id="username" name="username" className="input" defaultValue="sassan" autoComplete="username" required minLength={3} maxLength={40} />
            </div>
            <div>
              <label className="label" htmlFor="password">Password (min. 10 characters)</label>
              <input id="password" name="password" type="password" className="input" autoComplete="new-password" required minLength={10} />
            </div>
            <div>
              <label className="label" htmlFor="confirm">Repeat password</label>
              <input id="confirm" name="confirm" type="password" className="input" autoComplete="new-password" required minLength={10} />
            </div>
            <SubmitButton className="btn-primary w-full" pendingText="Creating…">Create admin account</SubmitButton>
          </ActionForm>
        </div>
      </div>
    </div>
  );
}
