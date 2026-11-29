import { Brand } from "@/components/Brand";
import BookingWidget from "@/components/BookingWidget";
import { TZ } from "@/lib/time";

export default function Home() {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Brand />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Book a consulting appointment
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
            Choose a date and a time that suits you, add your meeting link, and confirm. No account needed.
          </p>
        </div>
        <BookingWidget timeZone={TZ} />
      </main>
      <footer className="mx-auto max-w-5xl px-4 pb-10 text-xs text-slate-400 sm:px-6">
        © {new Date().getFullYear()} Sassan Schedule
      </footer>
    </div>
  );
}
