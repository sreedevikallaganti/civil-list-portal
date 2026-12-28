// src/components/auth/LoginForm.tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Eye, EyeOff, Info, Loader2, LogIn, Lock, Mail } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

/* One sign-in for everyone — Admin, Super Admin, Editor, Viewer and PocketBase superusers.
   The account's role (users.role) decides what they can do once inside; nobody picks it here. */

const DASHBOARD_ROUTE = '/';

/* same fields as the rest of the app (Settings, Employees forms) */
const inputCls =
  'w-full rounded-xl border border-slate-200 bg-slate-50/80 py-3 pl-11 pr-4 text-sm text-slate-900 placeholder-slate-400 transition-all focus:border-royal-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-royal-500/10';
const labelCls = 'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500';

export default function LoginForm() {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  const fail = (message: string) => {
    setError(message);
    setShake(false);
    requestAnimationFrame(() => setShake(true));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      fail('Please enter your email and password.');
      return;
    }

    setBusy(true);
    try {
      // the shared sign-in: checks "users" first, then PocketBase superusers; blocks deactivated accounts
      const result = await login(email, password);
      if (!result.ok) {
        fail(result.error);
        return;
      }
      router.replace(DASHBOARD_ROUTE);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {/* Email */}
      <div>
        <label htmlFor="login-email" className={labelCls}>Email address</label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            autoFocus
            value={email}
            onChange={(e) => { setEmail(e.target.value); setError(null); }}
            placeholder="name@brihaspathi.com"
            className={inputCls}
          />
        </div>
      </div>

      {/* Password */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label htmlFor="login-password" className={`${labelCls} mb-0`}>Password</label>
          <button type="button" onClick={() => setForgotOpen((v) => !v)} aria-expanded={forgotOpen}
            className="text-xs font-semibold text-royal-700 hover:underline">
            Forgot password?
          </button>
        </div>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError(null); }}
            placeholder="Your password"
            className={`${inputCls} pr-11`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        {/* there is no self-service reset — say who can help instead of a dead link */}
        {forgotOpen && (
          <p className="mt-2 flex items-start gap-2 rounded-xl bg-royal-50 px-3.5 py-2.5 text-xs leading-relaxed text-royal-800">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Ask your administrator to set a new password for you. Once you’re signed in, you can change it in Settings → Security.
          </p>
        )}
      </div>

      {/* Error */}
      {error && (
        <div
          role="alert"
          onAnimationEnd={() => setShake(false)}
          className={`flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ${shake ? 'animate-[loginShake_.35s_ease]' : ''}`}
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* Submit */}
      <button type="submit" disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded-full bg-royal-700 py-3 text-sm font-semibold text-white shadow-lg shadow-royal-900/15 transition-all hover:-translate-y-0.5 hover:bg-royal-800 active:scale-[0.99] disabled:translate-y-0 disabled:cursor-wait disabled:opacity-70">
        {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</> : <><LogIn className="h-4 w-4" /> Sign in</>}
      </button>

      <style>{`@keyframes loginShake { 0%,100% { transform: translateX(0) } 25% { transform: translateX(-4px) } 75% { transform: translateX(4px) } }`}</style>
    </form>
  );
}
