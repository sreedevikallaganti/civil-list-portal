// src/app/login/page.tsx — sign-in, in the app's own look: ivory page, periwinkle panel with
// the gold "Meetings" wordmark (like the sidebar), serif headings, royal buttons.
import Image from 'next/image';
import Link from 'next/link';
import { CalendarDays, Check, Users, Bell } from 'lucide-react';
import LoginForm from '@/components/auth/LoginForm';

const FEATURES = [
  { icon: CalendarDays, text: 'Every meeting, agenda and minute in one place' },
  { icon: Users, text: 'The full IAS, IPS, IFS and IRS directory' },
  { icon: Bell, text: 'Reminders, follow-ups and occasions on time' },
];

function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white ${light ? 'ring-2 ring-gold-300/60' : 'ring-1 ring-stone-line'}`}>
        <Image src="/brand/brihaspathi-mark.png" alt="" width={36} height={36} className="h-9 w-9 object-contain" priority />
      </span>
      <span className="leading-tight">
        <span className={`block font-display text-xl font-semibold ${light ? 'text-white' : 'text-slate-900'}`}>Brihaspathi</span>
        <span className={`mt-0.5 block font-sans text-xs font-semibold uppercase tracking-[0.28em] ${light ? 'text-gold-100' : 'text-gold-600'}`}>Meetings</span>
      </span>
    </div>
  );
}

export default function LoginPage() {
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-ivory px-4 py-8 sm:px-6">
      <div className="grid w-full max-w-[1000px] overflow-hidden rounded-3xl border border-stone-line bg-white shadow-[0_30px_60px_-30px_rgba(22,41,95,0.35)] md:grid-cols-[1.05fr_1fr]">
        {/* ── Left: brand panel (same royal + gold as the sidebar) ── */}
        <div className="relative hidden flex-col justify-between overflow-hidden border-r-2 border-gold-500 bg-gradient-to-br from-peri-700 via-peri-500 to-peri-500 p-10 text-white md:flex lg:p-12">
          <Wordmark light />

          <div className="my-12">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gold-100">Meeting management</p>
            <h1 className="mt-3 font-display text-4xl font-medium leading-[1.15] lg:text-[2.75rem]">
              Every meeting,<br />kept as it happened.
            </h1>
            <ul className="mt-8 space-y-3.5">
              {FEATURES.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 text-sm text-peri-50">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-gold-100">
                    <Icon className="h-4 w-4" />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center gap-3 text-xs text-peri-100">
            <span className="h-px w-10 bg-gold-500/70" />
            {today}
          </div>
        </div>

        {/* ── Right: the form ── */}
        <div className="flex items-center justify-center px-6 py-10 sm:px-10 lg:px-12">
          <div className="w-full max-w-[380px]">
            {/* the wordmark on phones, where the brand panel is hidden */}
            <div className="mb-8 md:hidden"><Wordmark /></div>

            <h2 className="font-display text-3xl font-medium text-slate-900">Welcome back</h2>
            <p className="mt-1.5 text-sm text-slate-500">Sign in with your work email to continue.</p>

            <div className="mt-8">
              <LoginForm />
            </div>

            <div className="mt-7 flex items-start gap-2.5 rounded-2xl bg-ivory px-4 py-3 text-xs leading-relaxed text-slate-500">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-royal-600" />
              <span>
                New here? Your administrator creates your account and approves it.{' '}
                <a href="mailto:admin@civillist.com" className="font-semibold text-royal-700 hover:underline">Contact your administrator</a>
              </span>
            </div>
          </div>
        </div>
      </div>

      <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-slate-500">
        <span>© {new Date().getFullYear()} Brihaspathi Meetings</span>
        <span aria-hidden>·</span>
        <Link href="/privacy" className="font-medium text-royal-700 hover:underline">Privacy Policy</Link>
        <span aria-hidden>·</span>
        <Link href="/terms" className="font-medium text-royal-700 hover:underline">Terms of Service</Link>
      </p>
    </div>
  );
}
