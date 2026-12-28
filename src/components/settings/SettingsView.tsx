'use client';

/* SettingsView — /settings: the signed-in person's own account.
     • My profile   — photo, name, phone (editable); email, role, department, status (read-only:
                      those are managed by an admin on the Users page / in PocketBase)
     • Security     — change password (signs straight back in with the new one)
     • Preferences  — sidebar, default calendar view, tooltips (kept in this browser)
     • Notifications — which bell items and pop-ups you get (kept in this browser)
     • Emails       — who invites and greetings are sent as (kept in this browser)
   PocketBase superusers have no app profile: they see their account details and a note.
   Approval (users.verified) is given in PocketBase only — this page just shows it. */

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClientResponseError } from 'pocketbase';
import {
  AlertCircle, Bell, BellRing, Building2, CalendarDays, Camera, Check, CheckCircle2, Clock, Eye, EyeOff, Gift,
  ListChecks, Loader2, LogOut, Mail, MapPin, MessageSquareText, MonitorSmartphone, NotebookPen, PanelLeftClose, Send, Share,
  Shield, Smartphone, SquarePlus, Timer, Trash2, UserRound, Users,
} from 'lucide-react';
import pb from '@/lib/pocketbase';
import { logActivity } from '@/lib/activity';
import { useAuth } from '@/contexts/AuthContext';
import { roleOf } from '@/lib/roles';
import { cleanName, nameError, phoneError } from '@/lib/validation';
import { compressImage } from '@/lib/memories/compressImage';
import { PREF_KEYS, PREFS_EVENT, mutedKinds, readPref, writePref } from '@/lib/preferences';
import SendAsPicker, { useSendAs } from '@/components/SendAsPicker';
import PhoneInput from '@/components/PhoneInput';
import { promptInstall, useInstallState } from '@/lib/pwa';
import { showToast } from '@/components/Toaster';
import GoogleAccountsSection from '@/components/settings/GoogleAccountsSection';

type Tab = 'profile' | 'security' | 'notifications' | 'emails' | 'preferences' | 'google' | 'app';
const TABS: { value: Tab; label: string; icon: typeof UserRound; hint: string }[] = [
  { value: 'profile', label: 'My profile', icon: UserRound, hint: 'Photo, name and phone' },
  { value: 'security', label: 'Security', icon: Shield, hint: 'Password and devices' },
  { value: 'notifications', label: 'Notifications', icon: Bell, hint: 'Bell and pop-up alerts' },
  { value: 'emails', label: 'Emails', icon: Send, hint: 'Who invites and wishes come from' },
  // hidden for now — put back to show it again:
  // { value: 'preferences', label: 'Preferences', icon: SlidersHorizontal, hint: 'How the app behaves for you' },
  { value: 'google', label: 'Google accounts', icon: CalendarDays, hint: 'Send meetings from' },
  // hidden for now — put back to show it again:
  // { value: 'app', label: 'Mobile app', icon: Smartphone, hint: 'Install Brihaspathi Meetings on your phone' },
];

const ACCESS_TEXT = {
  admin: 'Full access, including settings for Google Calendar and email',
  editor: 'Can create, edit, reschedule and delete meetings, and send invites',
  viewer: 'Can view everything, but not change it',
} as const;

/* same badge as the Users page */
const ACCESS_BADGE = {
  admin: { label: 'Admin', cls: 'bg-royal-50 text-royal-700 ring-royal-600/20' },
  editor: { label: 'Editor', cls: 'bg-sky-50 text-sky-700 ring-sky-600/15' },
  viewer: { label: 'View only', cls: 'bg-slate-100 text-slate-600 ring-slate-500/15' },
} as const;

const fmtWhen = (v?: string) => {
  if (!v) return '';
  const d = new Date(v.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return sameDay ? `Today, ${time}` : `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}, ${time}`;
};

/** This person's recent sign-ins and password changes, from Reports → Activity Log.
    null while loading; [] when there are none (or the log can't be read). */
function useMyActivity(userId?: string) {
  const [rows, setRows] = useState<{ action: string; timestamp: string; user_agent?: string }[] | null>(null);
  useEffect(() => {
    if (!userId) { setRows([]); return; }
    let live = true;
    pb.collection('activity_logs')
      .getList(1, 20, { filter: pb.filter('user_id = {:id} && (action = "login" || action = "password changed")', { id: userId }), sort: '-timestamp', requestKey: null })
      .then((r) => live && setRows(r.items as never))
      .catch(() => live && setRows([]));
    return () => { live = false; };
  }, [userId]);
  return rows;
}

/** "Chrome on Windows" from a user-agent string. */
const deviceOf = (ua = '') => {
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone / iPad' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return [browser, os].filter(Boolean).join(' on ');
};

const fmtDate = (v?: string) =>
  v ? new Date(v.replace(' ', 'T')).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
const listText = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v ?? '')).trim();
const initialsOf = (name: string, email: string) =>
  (name.trim() ? name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('') : (email[0] || 'U')).toUpperCase();

const errorText = (err: unknown, fallback: string) => {
  if (err instanceof ClientResponseError) {
    if (err.status === 403) return 'Your account isn’t allowed to change this — ask an admin.';
    const fields = err.response?.data as Record<string, { message?: string }> | undefined;
    const first = fields && Object.values(fields)[0]?.message;
    return first || err.message || fallback;
  }
  return fallback;
};

export default function SettingsView() {
  const router = useRouter();
  const { user, logout, login } = useAuth();
  const record = user as unknown as Record<string, any> | null;
  const isSuperuser = record?.collectionName === '_superusers';
  const access = roleOf(record);

  const [tab, setTab] = useState<Tab>('profile');
  useEffect(() => {
    const fromHash = window.location.hash.replace('#', '') as Tab;
    if (TABS.some((t) => t.value === fromHash)) setTab(fromHash);
  }, []);
  const go = (t: Tab) => {
    setTab(t);
    history.replaceState(null, '', `#${t}`);
  };

  const name = String(record?.name || '');
  const email = String(record?.email || '');
  const avatarUrl = record?.avatar ? pb.files.getURL(record as any, record.avatar, { thumb: '200x200' }) : '';

  const signOut = () => {
    logout();
    router.replace('/login');
  };

  return (
    <div className="relative min-h-screen bg-ivory p-0">
      <div className="relative mx-auto max-w-[1200px] pb-24">
        {/* App bar */}
        <div className="flex items-center gap-3 px-4 pb-2 pt-6 sm:px-8 lg:px-10">
          <div className="min-w-0">
            <h1 className="truncate font-display text-[1.75rem] font-medium leading-tight text-slate-900 sm:text-3xl">Settings</h1>
            <p className="mt-0.5 truncate text-xs text-slate-500">Your account and preferences</p>
          </div>
        </div>

        <div className="grid gap-6 bg-ivory p-3 sm:p-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:p-7">
          {/* ── Account card + tabs ── */}
          <aside className="space-y-4">
            {/* who is signed in — small; the photo itself is edited under My profile */}
            <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
              ) : (
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-royal-700 text-sm font-bold text-white">
                  {initialsOf(name, email)}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{name || email.split('@')[0] || 'Your account'}</p>
                <p className="truncate text-xs text-slate-500" title={email}>{email}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${ACCESS_BADGE[access].cls}`}>
                    {isSuperuser ? 'Platform owner' : ACCESS_BADGE[access].label}
                  </span>
                  {!isSuperuser && (record?.verified
                    ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Approved</span>
                    : <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">Waiting for approval</span>)}
                </div>
              </div>
            </div>

            <nav aria-label="Settings sections" className="rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-100">
              {TABS.map(({ value, label, icon: Icon, hint }) => (
                <button key={value} type="button" onClick={() => go(value)} aria-current={tab === value ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${tab === value ? 'bg-royal-700 text-white' : 'text-slate-600 hover:bg-royal-50 hover:text-royal-700'}`}>
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{label}</span>
                    <span className={`block truncate text-[11px] ${tab === value ? 'text-royal-100' : 'text-slate-400'}`}>{hint}</span>
                  </span>
                </button>
              ))}
              <button type="button" onClick={signOut}
                className="mt-1 flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-rose-600 transition-colors hover:bg-rose-50">
                <LogOut className="h-4 w-4" /> <span className="text-sm font-semibold">Sign out</span>
              </button>
            </nav>
          </aside>

          {/* ── Section ── */}
          <main className="min-w-0">
            {tab === 'profile' && <ProfileSection record={record} isSuperuser={isSuperuser} access={access} />}
            {tab === 'security' && <SecuritySection record={record} isSuperuser={isSuperuser} login={login} />}
            {tab === 'notifications' && <NotificationsSection />}
            {tab === 'emails' && <EmailsSection />}
            {tab === 'preferences' && <PreferencesSection />}
            {tab === 'google' && <GoogleAccountsSection isAdmin={access === 'admin'} />}
            {tab === 'app' && <AppSection />}
          </main>
        </div>
        {/* the public legal pages */}
        <p className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <Link href="/privacy" target="_blank" className="hover:text-violet-700">Privacy Policy</Link>
          <Link href="/terms" target="_blank" className="hover:text-violet-700">Terms of Service</Link>
        </p>
      </div>
    </div>
  );
}

/* ───────────────────────────── building blocks ───────────────────────────── */

function Card({ title, sub, children, footer }: { title: string; sub?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
      <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
        <h2 className="font-display text-lg font-medium text-slate-900">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
      </div>
      <div className="space-y-5 px-5 py-5 sm:px-6">{children}</div>
      {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 sm:px-6">{footer}</div>}
    </section>
  );
}

const inputCls = 'w-full rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition-all focus:border-violet-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10';
const labelCls = 'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400';

function ReadOnly({ icon, label, value, note }: { icon: ReactNode; label: string; value: string; note?: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-slate-50/80 px-4 py-3">
      <span className="mt-0.5 text-slate-400">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <p className="break-words text-sm font-medium text-slate-800">{value || '—'}</p>
        {note && <p className="mt-0.5 text-[11px] text-slate-400">{note}</p>}
      </div>
    </div>
  );
}

function SaveButton({ busy, children, disabled }: { busy: boolean; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="submit" disabled={busy || disabled}
      className="inline-flex items-center gap-2 rounded-full bg-royal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-royal-800 disabled:translate-y-0 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none">
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {children}
    </button>
  );
}

/* ───────────────────────────── My profile ───────────────────────────── */

function ProfileSection({ record, isSuperuser, access }: { record: Record<string, any> | null; isSuperuser: boolean; access: keyof typeof ACCESS_TEXT }) {
  const [name, setName] = useState(String(record?.name || ''));
  const [phone, setPhone] = useState(String(record?.phone || ''));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const dirty = name.trim() !== String(record?.name || '').trim() || phone !== String(record?.phone || '');
  /* the sign-in before this one (the newest entry is usually this session) — hidden when the log has none */
  const activity = useMyActivity(record?.id);
  const logins = (activity || []).filter((r) => r.action === 'login');
  const lastSignIn = logins[1] ?? logins[0] ?? null;
  const avatarUrl = record?.avatar ? pb.files.getURL(record as any, record.avatar, { thumb: '200x200' }) : '';

  /* re-read the account so the sidebar, header and this page show the change */
  const refresh = () => pb.collection('users').authRefresh().catch(() => {});

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const problem = nameError(name, { label: 'Full name' }) || phoneError(phone);
    if (problem) { setError(problem); return; }
    if (!record?.id) return;
    setSaving(true);
    setError('');
    try {
      await pb.collection('users').update(record.id, { name: name.trim(), phone });
      await refresh();
      logActivity('profile updated', 'user', `${name.trim()} updated their profile`, record.id);
      showToast('Profile saved', 'success');
    } catch (err) {
      setError(errorText(err, 'Couldn’t save your profile. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const changePhoto = async (file?: File) => {
    if (!file || !record?.id) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { showToast('Choose a JPG, PNG or WebP photo.', 'error'); return; }
    setPhotoBusy(true);
    try {
      const small = await compressImage(file, 600, 0.85);
      const data = new FormData();
      data.append('avatar', small);
      await pb.collection('users').update(record.id, data);
      await refresh();
      showToast('Photo updated', 'success');
    } catch (err) {
      showToast(errorText(err, 'Couldn’t upload the photo.'), 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = async () => {
    if (!record?.id) return;
    setPhotoBusy(true);
    try {
      await pb.collection('users').update(record.id, { avatar: null });
      await refresh();
      showToast('Photo removed', 'success');
    } catch (err) {
      showToast(errorText(err, 'Couldn’t remove the photo.'), 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  if (isSuperuser) {
    return (
      <Card title="My profile" sub="Platform owner account">
        <ReadOnly icon={<Mail className="h-4 w-4" />} label="Email" value={String(record?.email || '')} />
        <ReadOnly icon={<Shield className="h-4 w-4" />} label="Access" value={ACCESS_TEXT.admin} />
        <p className="text-sm text-slate-500">
          This is the platform owner account, so it has no app profile (photo, name or phone).
          Sign in with your own user account to edit a profile.
        </p>
      </Card>
    );
  }

  return (
    <form onSubmit={save} noValidate className="space-y-6">
      <Card
        title="My profile"
        sub="How you appear across Brihaspathi Meetings"
        footer={
          <>
            {dirty && (
              <button type="button" onClick={() => { setName(String(record?.name || '')); setPhone(String(record?.phone || '')); setError(''); }}
                className="rounded-full px-4 py-2.5 text-sm font-semibold text-slate-500 hover:bg-slate-100">
                Discard changes
              </button>
            )}
            {!dirty && !saving && <span className="mr-auto text-xs text-slate-400">No changes to save. Edit your name or phone to save.</span>}
            <SaveButton busy={saving} disabled={!dirty}>Save profile</SaveButton>
          </>
        }
      >
        {/* Photo */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative h-16 w-16 shrink-0">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="Your photo" className="h-16 w-16 rounded-full object-cover ring-2 ring-slate-100" />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-lg font-bold text-white">
                {initialsOf(String(record?.name || ''), String(record?.email || ''))}
              </span>
            )}
            {photoBusy && <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70"><Loader2 className="h-5 w-5 animate-spin text-violet-600" /></span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={photoBusy}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-violet-200 hover:text-violet-700 disabled:opacity-50">
              <Camera className="h-3.5 w-3.5" /> {avatarUrl ? 'Change photo' : 'Add photo'}
            </button>
            {avatarUrl && (
              <button type="button" onClick={removePhoto} disabled={photoBusy}
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50">
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            )}
          </div>
          <p className="w-full text-[11px] text-slate-400">JPG, PNG or WebP. Resized automatically.</p>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden
            onChange={(e) => { changePhoto(e.target.files?.[0]); e.target.value = ''; }} />
        </div>

        {/* Editable */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="set-name" className={labelCls}>Full name *</label>
            <input id="set-name" value={name} onChange={(e) => { setName(cleanName(e.target.value)); setError(''); }}
              autoComplete="name" placeholder="e.g. Tejaswi Rao" className={inputCls} />
          </div>
          <div>
            <label htmlFor="set-phone" className={labelCls}>Phone</label>
            <PhoneInput id="set-phone" value={phone} onChange={(v) => { setPhone(v); setError(''); }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-sm text-slate-900 focus-within:bg-white" />
          </div>
        </div>
        {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">{error}</p>}
      </Card>

      <Card title="Account details" sub="Set by an administrator. Ask an Admin to change these.">
        <div className="grid gap-3 sm:grid-cols-2">
          <ReadOnly icon={<Mail className="h-4 w-4" />} label="Email (sign-in)" value={String(record?.email || '')} />
          {/* role + permissions as one tile: the badge, what it allows, and what's stored */}
          <div className="flex items-start gap-3 rounded-2xl bg-slate-50/80 px-4 py-3">
            <span className="mt-0.5 text-slate-400"><Shield className="h-4 w-4" /></span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Access</p>
              <span className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${ACCESS_BADGE[access].cls}`}>{ACCESS_BADGE[access].label}</span>
              <p className="mt-1 text-xs text-slate-500">{ACCESS_TEXT[access]}</p>
              {(record?.role || listText(record?.permissions)) && (
                <p className="mt-0.5 text-[11px] text-slate-400">Stored as: {[record?.role, listText(record?.permissions)].filter(Boolean).join(' · ')}</p>
              )}
            </div>
          </div>
          <ReadOnly icon={<Building2 className="h-4 w-4" />} label="Department" value={String(record?.department || '')} />
          <div className="flex items-start gap-3 rounded-2xl bg-slate-50/80 px-4 py-3">
            <span className="mt-0.5 text-slate-400">{record?.verified ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}</span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Approval</p>
              <p className={`text-sm font-medium ${record?.verified ? 'text-emerald-700' : 'text-amber-700'}`}>{record?.verified ? 'Approved' : 'Waiting for approval'}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">{record?.verified ? 'Your account was approved by an administrator.' : 'An administrator approves accounts in PocketBase.'}</p>
            </div>
          </div>
          <ReadOnly icon={<CalendarDays className="h-4 w-4" />} label="Member since" value={fmtDate(record?.created)} />
          {lastSignIn && (
            <ReadOnly icon={<Clock className="h-4 w-4" />} label="Last sign-in" value={fmtWhen(lastSignIn.timestamp)} note={deviceOf(lastSignIn.user_agent) || undefined} />
          )}
        </div>
      </Card>
    </form>
  );
}

/* ───────────────────────────── Security ───────────────────────────── */

function SecuritySection({ record, isSuperuser, login }: {
  record: Record<string, any> | null; isSuperuser: boolean;
  login: (email: string, password: string) => Promise<{ ok: boolean }>;
}) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const checks = [
    { ok: next.length >= 8, text: 'At least 8 characters' },
    { ok: /[a-zA-Z]/.test(next) && /\d/.test(next), text: 'Letters and numbers' },
    { ok: !!next && next === confirm, text: 'Both new passwords match' },
    { ok: !!next && next !== current, text: 'Different from the current password' },
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!current) { setError('Enter your current password.'); return; }
    const failed = checks.find((c) => !c.ok);
    if (failed) { setError(`New password: ${failed.text.toLowerCase()}.`); return; }
    if (!record?.id) return;
    setSaving(true);
    setError('');
    try {
      const collection = isSuperuser ? '_superusers' : 'users';
      await pb.collection(collection).update(record.id, { oldPassword: current, password: next, passwordConfirm: confirm });
      // changing the password ends the session → sign straight back in with the new one
      const again = await login(String(record.email || ''), next);
      setCurrent(''); setNext(''); setConfirm('');
      logActivity('password changed', 'user', `${record.name || record.email || 'User'} changed their password`, record.id);
      showToast(again.ok ? 'Password changed' : 'Password changed — please sign in again', 'success');
    } catch (err) {
      const msg = errorText(err, 'Couldn’t change the password.');
      setError(/old ?password|invalid/i.test(msg) ? 'The current password is wrong.' : msg);
    } finally {
      setSaving(false);
    }
  };

  const field = (id: string, label: string, value: string, set: (v: string) => void, auto: string) => (
    <div>
      <label htmlFor={id} className={labelCls}>{label}</label>
      <input id={id} type={show ? 'text' : 'password'} value={value} autoComplete={auto}
        onChange={(e) => { set(e.target.value); setError(''); }} className={inputCls} />
    </div>
  );

  const activity = useMyActivity(record?.id);
  const lastChange = (activity || []).find((r) => r.action === 'password changed');

  return (
    <div className="space-y-6">
    <form onSubmit={submit} noValidate>
      <Card
        title="Change password"
        sub={`You stay signed in on this device; other devices will need the new password.${activity === null ? '' : lastChange ? ` Last changed ${fmtWhen(lastChange.timestamp)}.` : ' No change recorded yet.'}`}
        footer={<SaveButton busy={saving}>Change password</SaveButton>}
      >
        <div className="grid gap-4 sm:max-w-md">
          {field('set-current', 'Current password', current, setCurrent, 'current-password')}
          {field('set-new', 'New password', next, setNext, 'new-password')}
          {field('set-confirm', 'Confirm new password', confirm, setConfirm, 'new-password')}
          <button type="button" onClick={() => setShow((v) => !v)} className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-violet-700">
            {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {show ? 'Hide passwords' : 'Show passwords'}
          </button>
        </div>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.text} className={`flex items-center gap-2 text-xs ${c.ok ? 'text-emerald-700' : 'text-slate-400'}`}>
              <span className={`flex h-4 w-4 items-center justify-center rounded-full ${c.ok ? 'bg-emerald-100' : 'bg-slate-100'}`}><Check className="h-3 w-3" /></span>
              {c.text}
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">{error}</p>}
      </Card>
    </form>
    {!isSuperuser && <SignOutEverywhere record={record} login={login} />}
    </div>
  );
}

/* Signs out every other device. PocketBase ends all sessions when the password is set again,
   so this sets the same password again (confirmed by typing it) and signs this device back in. */
function SignOutEverywhere({ record, login }: {
  record: Record<string, any> | null;
  login: (email: string, password: string) => Promise<{ ok: boolean }>;
}) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) { setError('Enter your password to confirm.'); return; }
    if (!record?.id) return;
    setBusy(true);
    setError('');
    try {
      await pb.collection('users').update(record.id, { oldPassword: password, password, passwordConfirm: password });
      const again = await login(String(record.email || ''), password);
      setPassword('');
      setOpen(false);
      showToast(again.ok ? 'Signed out on all other devices' : 'Signed out everywhere — please sign in again', 'success');
    } catch (err) {
      const msg = errorText(err, 'Couldn’t sign out the other devices.');
      setError(/old ?password|invalid/i.test(msg) ? 'That password is wrong.' : msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Signed-in devices" sub="Lost a phone, or signed in on a shared computer? End every other session.">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-full border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50">
          <LogOut className="h-4 w-4" /> Sign out on all other devices
        </button>
      ) : (
        <form onSubmit={run} noValidate className="grid gap-3 sm:max-w-md">
          <label htmlFor="set-everywhere" className={labelCls}>Your password</label>
          <input id="set-everywhere" type="password" autoComplete="current-password" value={password} autoFocus
            onChange={(e) => { setPassword(e.target.value); setError(''); }} className={inputCls} />
          <p className="text-xs text-slate-500">Your password stays the same. Every other device will need to sign in again; this one stays signed in.</p>
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={busy}
              className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />} Sign out other devices
            </button>
            <button type="button" onClick={() => { setOpen(false); setPassword(''); setError(''); }}
              className="rounded-full px-4 py-2.5 text-sm font-semibold text-slate-500 hover:bg-slate-100">
              Cancel
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}

/* ───────────────────────────── Notifications ───────────────────────────── */

const NOTIFY_GROUPS: { kinds: string[]; icon: ReactNode; title: string; text: string }[] = [
  { kinds: ['starting', 'today'], icon: <Timer className="h-4 w-4" />, title: 'Today’s meetings', text: 'Meetings today, and a nudge shortly before one starts.' },
  { kinds: ['followup', 'overdue'], icon: <ListChecks className="h-4 w-4" />, title: 'Follow-ups', text: 'Follow-ups that are due or overdue.' },
  { kinds: ['minutes'], icon: <NotebookPen className="h-4 w-4" />, title: 'Minutes', text: 'Finished meetings that still need minutes.' },
  { kinds: ['occasion'], icon: <Gift className="h-4 w-4" />, title: 'Birthdays and anniversaries', text: 'Officers’ occasions coming up. Nothing is sent automatically.' },
  { kinds: ['posting'], icon: <Users className="h-4 w-4" />, title: 'Posting changes', text: 'When an officer you’ve met moves to a new post.' },
  { kinds: ['trip'], icon: <MapPin className="h-4 w-4" />, title: 'Trips', text: 'Who you could meet in a city you’re visiting.' },
];

function NotificationsSection() {
  const [muted, setMuted] = useState<string[]>([]);
  const [popups, setPopups] = useState(true);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');

  useEffect(() => {
    const sync = () => { setMuted(mutedKinds()); setPopups(readPref(PREF_KEYS.notifyPopups) !== 'off'); };
    sync();
    setPermission(typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported');
    window.addEventListener(PREFS_EVENT, sync);
    return () => window.removeEventListener(PREFS_EVENT, sync);
  }, []);

  const setGroup = (kinds: string[], on: boolean) => {
    const next = on ? muted.filter((k) => !kinds.includes(k)) : [...new Set([...muted, ...kinds])];
    writePref(PREF_KEYS.notifyMuted, JSON.stringify(next));
  };

  return (
    <div className="space-y-6">
      <Card title="In the bell" sub="What shows in the bell at the top of the menu. Saved in this browser.">
        {NOTIFY_GROUPS.map((g) => (
          <Toggle key={g.title} icon={g.icon} title={g.title} text={g.text}
            on={!g.kinds.some((k) => muted.includes(k))} onChange={(v) => setGroup(g.kinds, v)} />
        ))}
      </Card>

      <Card title="Pop-up alerts" sub="A phone or desktop notification for meetings about to start and overdue follow-ups.">
        <Toggle icon={<BellRing className="h-4 w-4" />} title="Show pop-up alerts" text="They still appear in the bell when this is off."
          on={popups} onChange={(v) => writePref(PREF_KEYS.notifyPopups, v ? 'on' : 'off')} />
        {popups && permission === 'default' && (
          <button type="button" onClick={() => Notification.requestPermission().then(setPermission).catch(() => {})}
            className="inline-flex items-center gap-2 rounded-full bg-royal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-royal-800">
            <BellRing className="h-3.5 w-3.5" /> Allow pop-ups in this browser
          </button>
        )}
        {popups && permission === 'denied' && (
          <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
            This browser is blocking pop-ups from Brihaspathi Meetings. Allow notifications in the browser’s site settings (the icon left of the address).
          </p>
        )}
        {permission === 'unsupported' && <p className="text-xs text-slate-400">This browser can’t show pop-up alerts.</p>}
      </Card>

      <p className="px-1 text-xs text-slate-400">
        Reminder emails go to the people in each meeting (the officer and attendees), not to you, so they aren’t switched on or off here.
      </p>
    </div>
  );
}

/* ───────────────────────────── Emails ───────────────────────────── */

function EmailsSection() {
  const sendAs = useSendAs();
  return (
    <Card title="Emails are sent as" sub="Used for meeting invites and for birthday and anniversary wishes. Saved in this browser; you can still change it before each send.">
      {sendAs.loading ? (
        <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading the email accounts…</div>
      ) : sendAs.me ? (
        <SendAsPicker state={sendAs} />
      ) : (
        <p className="text-sm text-slate-500">No sending account is set up yet. An admin can connect one under <b>Google accounts</b>.</p>
      )}
      <p className="flex items-start gap-2 rounded-xl bg-gold-50 px-4 py-3 text-xs text-gold-800">
        <Gift className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Birthday and anniversary wishes are never sent automatically. They go out only when someone clicks Send on the Occasions page.
      </p>
    </Card>
  );
}

/* ───────────────────────────── Preferences ───────────────────────────── */

const VIEWS = ['day', 'week', 'month', 'year', 'agenda'] as const;

function PreferencesSection() {
  const [collapsed, setCollapsed] = useState(false);
  const [view, setView] = useState<string>('month');
  const [tips, setTips] = useState(true);

  // read after mount (the server has no localStorage), and follow changes made elsewhere (Ctrl + B)
  useEffect(() => {
    const sync = () => {
      setCollapsed(readPref(PREF_KEYS.sidebarCollapsed) === '1');
      setView(readPref(PREF_KEYS.calendarView) || 'month');
      setTips(readPref(PREF_KEYS.tooltips) !== 'off');
    };
    sync();
    window.addEventListener(PREFS_EVENT, sync);
    return () => window.removeEventListener(PREFS_EVENT, sync);
  }, []);

  return (
    <Card title="Preferences" sub="Saved in this browser — they apply straight away">
      <Toggle
        icon={<PanelLeftClose className="h-4 w-4" />}
        title="Compact sidebar"
        text="Show the menu as icons only, to give pages more room. Shortcut: Ctrl + B."
        on={collapsed}
        onChange={(v) => writePref(PREF_KEYS.sidebarCollapsed, v ? '1' : '0')}
      />
      <Toggle
        icon={<MessageSquareText className="h-4 w-4" />}
        title="Tooltips"
        text="Show a short explanation when you point at a button or a value."
        on={tips}
        onChange={(v) => writePref(PREF_KEYS.tooltips, v ? 'on' : 'off')}
      />
      <div className="flex flex-wrap items-start gap-3 rounded-2xl bg-slate-50/80 px-4 py-3.5">
        <span className="mt-0.5 text-slate-400"><CalendarDays className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-800">Calendar opens in</p>
          <p className="text-xs text-slate-500">The view you see first on the <Link href="/calendar" className="text-violet-700 hover:underline">Calendar</Link> page.</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Default calendar view">
            {VIEWS.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={view === v}
                onClick={() => writePref(PREF_KEYS.calendarView, v)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition-all ${view === v ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-violet-300'}`}>
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

function Toggle({ icon, title, text, on, onChange }: { icon: ReactNode; title: string; text: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-slate-50/80 px-4 py-3.5">
      <span className="mt-0.5 text-slate-400">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-800">{title}</p>
        <p className="text-xs text-slate-500">{text}</p>
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label={title} onClick={() => onChange(!on)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${on ? 'bg-royal-700' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </div>
  );
}

/* ───────────────────────────── Mobile app ───────────────────────────── */

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">{n}</span>
      <span className="pt-0.5 text-sm text-slate-600">{children}</span>
    </li>
  );
}

function AppSection() {
  const { canPrompt, installed, ios } = useInstallState();
  const [address, setAddress] = useState('');
  useEffect(() => setAddress(window.location.origin), []);
  const secure = address.startsWith('https://') || /\/\/(localhost|127\.0\.0\.1)(:|$)/.test(address);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      showToast('Link copied — open it on your phone', 'success');
    } catch {
      showToast('Copy didn’t work — select the link and copy it', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <Card title="Brihaspathi Meetings on your phone" sub="Install it like an app — its own icon, full screen, no app store needed">
        <div className={`flex flex-wrap items-center gap-4 rounded-2xl px-4 py-4 ${installed ? 'bg-emerald-50' : 'bg-violet-50/70'}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="h-14 w-14 rounded-2xl shadow-sm" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">
              {installed ? 'Installed on this device' : canPrompt ? 'Ready to install on this device' : 'Brihaspathi Meetings app'}
            </p>
            <p className="text-xs text-slate-500">
              {installed
                ? 'You’re using the installed app. Updates arrive automatically.'
                : 'Opens from your home screen, full screen, with the Brihaspathi Meetings icon. Always up to date.'}
            </p>
          </div>
          {!installed && canPrompt && (
            <button type="button" onClick={async () => { if ((await promptInstall()) === 'accepted') showToast('Brihaspathi Meetings is being installed', 'success'); }}
              className="inline-flex items-center gap-2 rounded-full bg-royal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-royal-800">
              <SquarePlus className="h-4 w-4" /> Install app
            </button>
          )}
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className={`rounded-2xl border px-4 py-4 ${ios ? 'border-violet-300 bg-white' : 'border-slate-100 bg-slate-50/60'}`}>
            <p className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900"><Smartphone className="h-4 w-4 text-slate-400" /> iPhone / iPad (Safari)</p>
            <ol className="space-y-2.5">
              <Step n={1}>Open Brihaspathi Meetings in <b>Safari</b>.</Step>
              <Step n={2}>Tap the <b>Share</b> button <Share className="inline h-4 w-4 align-[-3px]" /> at the bottom.</Step>
              <Step n={3}>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</Step>
            </ol>
          </div>
          <div className={`rounded-2xl border px-4 py-4 ${!ios ? 'border-violet-300 bg-white' : 'border-slate-100 bg-slate-50/60'}`}>
            <p className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900"><MonitorSmartphone className="h-4 w-4 text-slate-400" /> Android / computer (Chrome, Edge)</p>
            <ol className="space-y-2.5">
              <Step n={1}>Tap <b>Install</b> at the top of Brihaspathi Meetings (or the button above).</Step>
              <Step n={2}>No button? Open the browser menu <b>⋮</b> and choose <b>Install app</b> or <b>Add to Home screen</b>.</Step>
              <Step n={3}>Confirm with <b>Install</b>.</Step>
            </ol>
          </div>
        </div>
      </Card>

      <Card title="Open Brihaspathi Meetings on your phone" sub="Use this address in the phone’s browser, then install it from there">
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 select-all break-all rounded-xl bg-slate-50 px-4 py-2.5 text-sm text-slate-800 ring-1 ring-slate-200">{address || '…'}</code>
          <button type="button" onClick={copy}
            className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:border-violet-200 hover:text-violet-700">
            Copy link
          </button>
        </div>
        {!secure && address && (
          <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
            Phones only allow installing from a secure (<b>https://</b>) address. Install from the live site — this address works for viewing, not installing.
          </p>
        )}
      </Card>
    </div>
  );
}
