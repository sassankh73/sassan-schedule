import { redirect } from "next/navigation";
import { Brand } from "@/components/Brand";
import { ActionForm, SubmitButton } from "@/components/admin/ActionForm";
import { loginAction } from "../actions";
import { isAdmin, isSetupDone } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin login — Sassan Schedule" };

export default async function LoginPage() {
  if (!(await isSetupDone())) redirect("/admin/setup");
  if (await isAdmin()) redirect("/admin");
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center"><Brand /></div>
        <div className="card p-6">
          <h1 className="text-lg font-semibold text-slate-900">Administrator sign in</h1>
          <p className="mt-1 text-sm text-slate-500">Private area for managing availability and appointments.</p>
          <ActionForm action={loginAction} className="mt-5 space-y-4">
            <div>
              <label className="label" htmlFor="username">Username</label>
              <input id="username" name="username" className="input" autoComplete="username" required />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
            </div>
            <SubmitButton className="btn-primary w-full" pendingText="Signing in…">Sign in</SubmitButton>
          </ActionForm>
        </div>
      </div>
    </div>
  );
}
