import Link from "next/link";

export function Brand({ href = "/", suffix }: { href?: string; suffix?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4.5" width="18" height="16" rx="2.5" />
          <path d="M3 9.5h18M8 2.5v4M16 2.5v4M8.5 14.5l2.2 2.2 4.8-4.8" />
        </svg>
      </span>
      <span className="text-[17px] font-semibold tracking-tight text-slate-900">
        Sassan Schedule{suffix ? <span className="font-normal text-slate-500"> · {suffix}</span> : null}
      </span>
    </Link>
  );
}
