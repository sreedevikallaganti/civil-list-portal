// src/components/SideBar.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Calendar,
  Users,
  FileText,
  Settings,
  LogOut,
  Loader2,
  // Phone, // Other Contacts (hidden)
  CalendarDays,
  Briefcase,
  UserCog,
  Sparkles,
  // MapPinned, // Meeting Map (hidden)
  ChevronsLeft,
  ChevronsRight,
  CalendarHeart,
  Building2,
  Crown,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useOrg } from '@/contexts/OrgContext';
import pb from '@/lib/pocketbase';
import { NotificationBell } from '@/components/notifications/NotificationCenter';

/* open / onClose drive the slide-in drawer below the lg breakpoint; on desktop it's always visible,
   either full width (w-64) or collapsed to an icon rail (w-20). Collapsing never affects the phone drawer. */
export default function SideBar({
  open = false,
  onClose,
  collapsed = false,
  onToggleCollapsed,
}: {
  open?: boolean;
  onClose?: () => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}) {
  /* classes that only apply on desktop while collapsed */
  const railHide = collapsed ? 'lg:hidden' : '';
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { org, orgs, isOwner, enabled: tenancy, switchOrg } = useOrg();
type MenuItem = { href: string; label: string; icon: typeof LayoutDashboard };
const menuGroups: { name: string; items: MenuItem[] }[] = [
  { name: 'Workspace', items: [
    { href: '/', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/meetings', label: 'Meetings', icon: Calendar },
    { href: '/calendar', label: 'Calendar', icon: CalendarDays },
    { href: '/occasions', label: 'Occasions', icon: CalendarHeart },
  ] },
  { name: 'Directory', items: [
    { href: '/officers', label: 'Officers', icon: Users },
    { href: '/employees', label: 'Employees', icon: Briefcase },
    { href: '/associates', label: 'Associates', icon: Crown },
    { href: '/users', label: 'Users', icon: UserCog },
    // { href: '/other-contacts', label: 'Other Contacts', icon: Phone },
  ] },
  { name: 'Insights', items: [
    // Meeting Map — hidden until the feature is confirmed (page: src/app/map)
    // { href: '/map', label: 'Meeting Map', icon: MapPinned },
    { href: '/reports', label: 'Reports', icon: FileText },
    { href: '/recap', label: 'Yearly Recap', icon: Sparkles },
  ] },
  // platform owner (PocketBase superuser) only
  ...(isOwner ? [{ name: 'Admin', items: [{ href: '/organizations', label: 'Organisations', icon: Building2 }] }] : []),
  // your own account (profile, password, notifications) — not an admin tool
  { name: 'Account', items: [
    { href: '/settings', label: 'Settings', icon: Settings },
  ] },
];

  /* ---------- Real signed-in user (from PocketBase via AuthContext) ---------- */
  const displayName =
    user?.name?.trim() ||
    user?.email?.split('@')[0] ||
    'Signed in';

  // permissions can be a list in PocketBase, so it's not used as text here
  const subLabel = user?.department || user?.role || user?.email || '';

  /* profile photo (Settings → My profile), small thumbnail */
  const avatarUrl = user?.avatar ? pb.files.getURL(user as never, user.avatar, { thumb: '100x100' }) : '';

  const initials = (() => {
    if (user?.name?.trim()) {
      return user.name
        .trim()
        .split(/\s+/)
        .map((part) => part.charAt(0))
        .join('')
        .slice(0, 2)
        .toUpperCase();
    }
    return (user?.email?.charAt(0) || 'U').toUpperCase();
  })();

  const handleLogout = () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    logout();
    router.replace('/login');
  };

  return (
    /* ── FIXED SIDEBAR — same positioning contract as before:
          fixed / h-screen / z-30, above page content but below
          the off-canvas panels (z-40/z-50). Width unchanged (w-64)
          so your main-content offset keeps working. ── */
    <aside
      className={`fixed left-0 top-0 z-[60] flex h-screen w-64 flex-col border-r border-peri-600 bg-peri-500 text-white shadow-xl shadow-peri-900/25 transition-[transform,width] duration-300 lg:bottom-3 lg:left-3 lg:top-3 lg:z-30 lg:h-auto lg:translate-x-0 lg:rounded-[22px] lg:border-0 lg:shadow-[0_18px_40px_-18px_rgba(14,26,61,0.6)] ${
        collapsed ? 'lg:w-20' : ''
      } ${open ? 'translate-x-0' : '-translate-x-full'}`}
    >
      {/* Collapse / expand — desktop only, sits on the sidebar's right edge */}
      {onToggleCollapsed && (
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={`${collapsed ? 'Expand' : 'Collapse'} sidebar (Ctrl+B)`}
          className="absolute -right-3.5 top-[4.75rem] z-10 hidden h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-royal-200 bg-white text-royal-700 shadow-md transition-colors duration-200 hover:bg-gold-50 lg:flex"
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
        </button>
      )}

      {/* Brand — the Brihaspathi symbol (public/brand/brihaspathi-mark.png, cut from the full logo) on a white
          disc, "Brihaspathi Meetings" beside it, the bell on the right. Collapsed rail: the symbol alone. */}
      <div className={`shrink-0 px-4 pb-1 pt-5 ${collapsed ? 'lg:px-0 lg:pt-4' : ''}`}>
        <div className={`flex items-center gap-3 ${collapsed ? 'lg:flex-col lg:gap-3' : ''}`}>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_4px_12px_-4px_rgba(0,0,0,0.35)] ring-2 ring-gold-300/60">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/brihaspathi-mark.png" alt="Brihaspathi" className="h-8 w-8 object-contain" />
          </span>
          <span className={`min-w-0 flex-1 leading-tight ${railHide}`} title={org?.name}>
            <span className="block truncate font-display text-[1.2rem] font-semibold tracking-wide text-white">Brihaspathi</span>
            <span className="mt-0.5 block truncate font-sans text-[0.72rem] font-semibold uppercase tracking-[0.28em] text-gold-100">Meetings</span>
          </span>
          <NotificationBell className="hidden shrink-0 lg:flex" />
        </div>
      </div>

      {/* platform owner: which organisation they are working in */}
      {isOwner && tenancy && orgs.length > 0 && (
        <div className={`shrink-0 px-4 pt-3 ${railHide}`}>
          <label htmlFor="org-switch" className="mb-1 block px-1 text-[10px] font-bold uppercase tracking-[0.14em] text-peri-100">Organisation</label>
          <div className="relative">
            <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-royal-600" />
            <select
              id="org-switch"
              value={org?.id || ''}
              onChange={(e) => switchOrg(e.target.value)}
              className="w-full cursor-pointer appearance-none truncate rounded-xl border border-royal-200 bg-white py-2 pl-9 pr-3 text-sm font-semibold text-slate-800 outline-none transition-colors hover:border-royal-300 focus:border-royal-500"
            >
              {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}{o.status === 'suspended' ? ' (suspended)' : ''}</option>)}
            </select>
          </div>
        </div>
      )}

      {/* Navigation — grouped; spacing shrinks with the window height so it fits without a scroll bar */}
      <nav className={`flex min-h-0 flex-1 flex-col gap-[clamp(0.35rem,1.4vh,0.9rem)] overflow-y-auto overflow-x-hidden px-3.5 pb-3 pt-[clamp(0.5rem,1.6vh,1rem)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${collapsed ? 'lg:px-3' : ''}`}>
        {menuGroups.map((group) => (
          <div key={group.name}>
            <p className={`mb-1 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-peri-100 ${railHide}`}>{group.name}</p>
            {collapsed && <div className="mx-auto mb-1 hidden h-px w-8 bg-white/15 lg:block" aria-hidden="true" />}
            <div className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href || (item.href !== '/' && !!pathname?.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={onClose}
                    title={collapsed ? item.label : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    className={`group relative flex items-center gap-3 rounded-xl px-3 py-[clamp(0.3rem,1.05vh,0.6rem)] text-sm transition-colors duration-150 ${
                      collapsed ? 'lg:justify-center lg:px-0' : ''
                    } ${
                      isActive
                        ? 'bg-white/[0.16] font-semibold text-white before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-gold-200'
                        : 'font-medium text-peri-50 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? 'text-gold-100' : 'text-peri-100 group-hover:text-white'}`} />
                    <span className={`truncate ${railHide}`}>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User — pinned to the bottom */}
      <div className={`shrink-0 p-3 ${collapsed ? 'lg:px-2.5' : ''}`}>
        <div
          className={`flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-2.5 py-2 ${
            collapsed ? 'lg:flex-col lg:gap-2 lg:px-0' : ''
          }`}
        >
          {/* your photo + name → your own profile & settings */}
          <Link
            href="/settings"
            onClick={onClose}
            data-tooltip="Your profile & settings"
            className={`group flex min-w-0 flex-1 items-center gap-3 rounded-xl ${collapsed ? 'lg:flex-none' : ''}`}
          >
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-gold-300" />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-200 text-xs font-bold text-royal-900">
                {initials}
              </span>
            )}
            <span className={`min-w-0 flex-1 ${railHide}`}>
              <span className="block truncate text-sm font-semibold capitalize text-white group-hover:text-gold-200">{displayName}</span>
              <span className="block truncate text-xs text-peri-100">{subLabel}</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-full p-2 text-peri-100 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoggingOut ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <LogOut className="h-[18px] w-[18px]" />}
          </button>
        </div>
      </div>
    </aside>
  );
}