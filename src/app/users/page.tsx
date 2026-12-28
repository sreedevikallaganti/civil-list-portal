'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Search, ChevronLeft, ChevronRight, User, Users, Building2, Shield,
  X, Mail, Plus, Loader2, ExternalLink,
  Pencil, Trash2, RefreshCw, CheckCircle2, AlertCircle, AlertTriangle, KeyRound,
} from 'lucide-react';
import pb from '@/lib/pocketbase';
import CreateUserPanel from '@/components/users/CreateUserPanel';
import { DEPARTMENTS, canonicalDepartment, departmentError } from '@/lib/departments';
import { roleOf, canManageIntegrations, type Role } from '@/lib/roles';
import { useAuth } from '@/contexts/AuthContext';
import { Highlight, RowMenu, SortHead, type SortDir } from '@/components/directory/RowTools';

/* --------------------------- Department Color Configuration --------------------------- */

const DEPT_PALETTE: Record<string, {
  badge: string; dot: string; avatar: string; accentText: string; nameHover: string;
  gradient: string; accent: string; glow: string; hoverRow: string;
}> = {
  sky: {
    badge: 'bg-sky-50/80 text-sky-700 ring-1 ring-inset ring-sky-600/15',
    dot: 'bg-sky-500',
    avatar: 'from-sky-400 to-blue-600',
    accentText: 'text-sky-600',
    nameHover: 'group-hover:text-sky-700',
    gradient: 'from-sky-500 to-blue-600',
    accent: 'from-sky-400 to-blue-500',
    glow: 'shadow-blue-600/20',
    hoverRow: 'hover:bg-sky-50/50',
  },
  indigo: {
    badge: 'bg-indigo-50/80 text-indigo-700 ring-1 ring-inset ring-indigo-600/15',
    dot: 'bg-indigo-500',
    avatar: 'from-indigo-400 to-violet-600',
    accentText: 'text-indigo-600',
    nameHover: 'group-hover:text-indigo-700',
    gradient: 'from-indigo-500 to-violet-600',
    accent: 'from-indigo-400 to-violet-500',
    glow: 'shadow-slate-900/5',
    hoverRow: 'hover:bg-indigo-50/50',
  },
  amber: {
    badge: 'bg-amber-50/80 text-amber-700 ring-1 ring-inset ring-amber-600/20',
    dot: 'bg-amber-500',
    avatar: 'from-amber-400 to-orange-500',
    accentText: 'text-amber-600',
    nameHover: 'group-hover:text-amber-700',
    gradient: 'from-amber-500 to-orange-500',
    accent: 'from-amber-400 to-orange-500',
    glow: 'shadow-amber-600/20',
    hoverRow: 'hover:bg-amber-50/50',
  },
  emerald: {
    badge: 'bg-emerald-50/80 text-emerald-700 ring-1 ring-inset ring-emerald-600/15',
    dot: 'bg-emerald-500',
    avatar: 'from-emerald-400 to-green-600',
    accentText: 'text-emerald-600',
    nameHover: 'group-hover:text-emerald-700',
    gradient: 'from-emerald-500 to-green-600',
    accent: 'from-emerald-400 to-green-500',
    glow: 'shadow-emerald-600/20',
    hoverRow: 'hover:bg-emerald-50/50',
  },
  rose: {
    badge: 'bg-rose-50/80 text-rose-700 ring-1 ring-inset ring-rose-600/15',
    dot: 'bg-rose-500',
    avatar: 'from-rose-400 to-pink-600',
    accentText: 'text-rose-600',
    nameHover: 'group-hover:text-rose-700',
    gradient: 'from-rose-500 to-pink-600',
    accent: 'from-rose-400 to-pink-500',
    glow: 'shadow-rose-600/20',
    hoverRow: 'hover:bg-rose-50/50',
  },
  violet: {
    badge: 'bg-violet-50/80 text-violet-700 ring-1 ring-inset ring-violet-600/15',
    dot: 'bg-violet-500',
    avatar: 'from-violet-400 to-purple-600',
    accentText: 'text-violet-600',
    nameHover: 'group-hover:text-violet-700',
    gradient: 'from-violet-500 to-purple-600',
    accent: 'from-violet-400 to-purple-500',
    glow: 'shadow-slate-900/5',
    hoverRow: 'hover:bg-violet-50/50',
  },
};

const PALETTE_KEYS = Object.keys(DEPT_PALETTE);

const FALLBACK_CONFIG = {
  badge: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/15',
  dot: 'bg-slate-400',
  avatar: 'from-slate-400 to-slate-600',
  accentText: 'text-slate-600',
  nameHover: 'group-hover:text-slate-700',
  gradient: 'from-slate-500 to-slate-600',
  accent: 'from-slate-400 to-slate-500',
  glow: 'shadow-slate-600/20',
  hoverRow: 'hover:bg-slate-50',
};

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function getDeptConfig(dept?: string) {
  const d = (dept || '').trim();
  if (!d) return FALLBACK_CONFIG;
  return DEPT_PALETTE[PALETTE_KEYS[hashString(d) % PALETTE_KEYS.length]];
}

/* --------------------------------- General helpers --------------------------------- */

/* SOFT DELETE — collection that archives a full snapshot of a record before
   it's removed from its source collection, so it can be recovered later.
   (Same archive collection used by the officers and employees pages.) */
const ARCHIVE_COLLECTION = 'deleted_records';

const PER_PAGE_OPTIONS = [10, 25, 50];

/* Approval happens in PocketBase only — this page never verifies anyone */
const PENDING_HINT = 'Waiting for approval. Approval is given in PocketBase only: open the users collection, open this user and turn on “Verified”.';

/* the PocketBase admin screen for the users collection (shown to admins only) */
const PB_ADMIN_USERS = (() => {
  const base = String(process.env.NEXT_PUBLIC_POCKETBASE_URL || '').replace(/\/+$/, '');
  return /^https?:\/\//.test(base) ? `${base}/_/#/collections?collection=users` : '';
})();

/* what the account can do — worked out the same way the app and the API rules do (lib/roles) */
const ROLE_BADGE: Record<Role, { label: string; cls: string; hint: string }> = {
  admin:  { label: 'Admin',     cls: 'bg-royal-50 text-royal-700 ring-royal-600/20', hint: 'Everything, including settings and Google connection' },
  editor: { label: 'Editor',    cls: 'bg-sky-50 text-sky-700 ring-sky-600/15',       hint: 'Create, edit and delete meetings; send invites' },
  viewer: { label: 'View only', cls: 'bg-slate-100 text-slate-600 ring-slate-500/15', hint: 'Can look, cannot change anything' },
};

const formatDay = (value?: string) => {
  if (!value) return '—';
  const d = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

function getPaginationRange(current: number, total: number): (number | 'dots')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, 'dots', total];
  if (current >= total - 3) return [1, 'dots', total - 4, total - 3, total - 2, total - 1, total];
  return [1, 'dots', current - 1, current, current + 1, 'dots', total];
}

const getInitials = (name: string) =>
  (name || '?').trim().split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

const formatDate = (value?: string) => {
  if (!value) return '—';
  const d = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

/* Resolve the PocketBase avatar file URL (works across SDK versions) */
function avatarUrl(u: any): string {
  if (!u?.avatar) return '';
  try {
    if (typeof (pb as any).getFileUrl === 'function') return (pb as any).getFileUrl(u, u.avatar);
    if (typeof (pb as any).files?.getURL === 'function') return (pb as any).files.getURL(u, u.avatar);
  } catch { /* ignore */ }
  return '';
}

const EMPTY_FORM = {
  name: '',
  email: '',
  department: '',
  permissions: '',
};

/* ------------------------------ Animation helpers ------------------------------ */

function AnimationStyles() {
  return (
    <style>{`
      @keyframes usrFadeUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
      @keyframes usrFadeIn { from { opacity: 0; } to { opacity: 1; } }
      @keyframes usrPop { from { opacity: 0; transform: scale(.85); } to { opacity: 1; transform: scale(1); } }
      @keyframes usrOverlay { from { opacity: 0; } to { opacity: 1; } }
      @keyframes usrPanel { from { transform: translateX(100%); } to { transform: translateX(0); } }
      @keyframes usrModal { from { opacity: 0; transform: translateY(16px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
      @keyframes usrBlobA { 0%,100% { transform: translate(0,0) scale(1); } 50% { transform: translate(34px,26px) scale(1.06); } }
      @keyframes usrBlobB { 0%,100% { transform: translate(0,0) scale(1); } 50% { transform: translate(-28px,20px) scale(1.05); } }
      @keyframes usrBlobC { 0%,100% { transform: translate(0,0) scale(1); } 50% { transform: translate(20px,-26px) scale(1.04); } }
      @keyframes usrShimmer { 100% { transform: translateX(100%); } }

      .usr-fade-up { opacity: 0; animation: usrFadeUp .65s cubic-bezier(.22,1,.36,1) forwards; }
      .usr-fade-in { opacity: 0; animation: usrFadeIn .45s ease forwards; }
      .usr-pop { opacity: 0; animation: usrPop .5s cubic-bezier(.34,1.56,.64,1) forwards; }
      .usr-overlay { animation: usrOverlay .3s ease forwards; }
      .usr-panel { animation: usrPanel .4s cubic-bezier(.32,.72,0,1) forwards; }
      .usr-modal { animation: usrModal .35s cubic-bezier(.22,1,.36,1) forwards; }
      .usr-blob-a { animation: usrBlobA 18s ease-in-out infinite; }
      .usr-blob-b { animation: usrBlobB 22s ease-in-out infinite; }
      .usr-blob-c { animation: usrBlobC 26s ease-in-out infinite; }
      .usr-skeleton { position: relative; overflow: hidden; background: #edeaf8; border-radius: .75rem; }
      .usr-skeleton::after { content: ''; position: absolute; inset: 0; transform: translateX(-100%);
        background: linear-gradient(90deg, transparent, rgba(255,255,255,.75), transparent); animation: usrShimmer 1.5s infinite; }

      @media (prefers-reduced-motion: reduce) {
        .usr-fade-up, .usr-fade-in, .usr-pop, .usr-panel, .usr-modal { animation: none; opacity: 1; }
        .usr-blob-a, .usr-blob-b, .usr-blob-c { animation: none; }
        .usr-skeleton::after { animation: none; }
      }
    `}</style>
  );
}

/* Smooth count-up animation for KPI numbers */
function useCountUp(target: number, duration = 700) {
  const [value, setValue] = useState(0);
  const prev = useRef(0);

  useEffect(() => {
    const from = prev.current;
    if (from === target) { setValue(target); return; }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(from + (target - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else prev.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return value;
}

function AnimatedNumber({ value }: { value: number }) {
  const display = useCountUp(value);
  return <span className="tabular-nums">{display.toLocaleString()}</span>;
}

/* ================================ Main Page ================================ */

export default function UsersPage() {
  const { user: me } = useAuth();
  const isAdmin = canManageIntegrations(me);
  const [users, setUsers] = useState<any[]>([]);

  /* SORT — click a column heading (newest first by default) */
  type UserSortKey = 'name' | 'created';
  const [sortKey, setSortKey] = useState<UserSortKey>('created');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const toggleSort = (k: UserSortKey) => {
    if (k === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(k); setSortDir(k === 'created' ? 'desc' : 'asc'); }
    setCurrentPage(1);
  };
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  /* Status filter: 'all' | 'verified' | 'pending' — driven by the KPI cards */
  const [statusFilter, setStatusFilter] = useState<'all' | 'verified' | 'pending'>('all');

  /* Department dropdown filter */
  const [department, setDepartment] = useState('All');
  const [allDepartments, setAllDepartments] = useState<string[]>([]);

  /* CREATE panel (your existing component) */
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  /* EDIT form panel */
  const [editingUser, setEditingUser] = useState<any>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  /* DELETE mode — confirmation modal state */
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  /* Stats for KPI cards */
  const [totalCount, setTotalCount] = useState(0);
  const [verifiedCount, setVerifiedCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [deptCount, setDeptCount] = useState(0);

  /* Departments KPI card — slide-down breakdown of users per department */
  const [deptBreakdown, setDeptBreakdown] = useState<{ name: string; count: number }[]>([]);
  const [deptPanelOpen, setDeptPanelOpen] = useState(false);

  /* Pagination state */
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [perPage, setPerPage] = useState(50);

  /* Off-canvas detail panel state */
  const [selectedUser, setSelectedUser] = useState<any>(null);

  /* The users table's DOM node, so clicking a KPI/stat card can
     smooth-scroll straight to it instead of leaving the user to scroll
     past the header/KPI cards manually. */
  const tableRef = useRef<HTMLDivElement>(null);

  /* SERVER-SIDE SEARCH — debounced */
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const loadToken = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    loadData(currentPage);
  }, [currentPage, statusFilter, department, perPage, debouncedSearch, sortKey, sortDir]);

  useEffect(() => { loadStats(); }, []);

  useEffect(() => {
    if (!loading && currentPage > 1 && users.length === 0) {
      setCurrentPage((p) => p - 1);
    }
  }, [loading, currentPage, users.length]);

  useEffect(() => {
    if (deleteTarget || editingUser || isCreateOpen) {
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = ''; };
    }
  }, [deleteTarget, editingUser, isCreateOpen]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (isCreateOpen) return;
      if (editingUser && !saving) { setEditingUser(null); setFormError(null); return; }
      if (deleteTarget && !deleteLoading) { setDeleteTarget(null); setDeleteError(null); return; }
      if (selectedUser) setSelectedUser(null);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedUser, isCreateOpen, deleteTarget, deleteLoading, editingUser, saving]);

  /* ------------------------------ Data Loading ----------------------------- */

  const SEARCHABLE_FIELDS = ['name', 'email', 'department', 'permissions'];

  async function fetchPage(page: number, per: number, query: string, status: string, dept: string) {
    const filters: string[] = [];
    if (status === 'verified') filters.push('verified = true');
    if (status === 'pending') filters.push('verified = false');
    if (dept !== 'All') {
      const d = dept.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      filters.push(`department = "${d}"`);
    }
    if (query) {
      const q = query.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      filters.push(`(${SEARCHABLE_FIELDS.map((f) => `${f} ~ "${q}"`).join(' || ')})`);
    }
    const opts: any = { sort: `${sortDir === 'desc' ? '-' : ''}${sortKey}` };
    if (filters.length) opts.filter = filters.join(' && ');
    return pb.collection('users').getList(page, per, opts);
  }

  async function loadData(page: number) {
    const requestId = ++loadToken.current;
    try {
      setLoading(true);
      const result = await fetchPage(page, perPage, debouncedSearch, statusFilter, department);

      if (requestId !== loadToken.current) return;

      setUsers(result.items);
      setTotalItems(result.totalItems);
      setTotalPages(Math.max(1, Math.ceil(result.totalItems / perPage)));
    } catch (error) {
      if (requestId === loadToken.current) {
        console.error('Error loading users:', error);
        setUsers([]);
      }
    } finally {
      if (requestId === loadToken.current) setLoading(false);
    }
  }

  async function loadStats() {
    try {
      const all = await pb.collection('users').getFullList();
      const verified = all.filter((u: any) => u.verified).length;
      setTotalCount(all.length);
      setVerifiedCount(verified);
      setPendingCount(all.length - verified);
      setDeptCount(new Set(all.map((u: any) => String(u.department || '').trim()).filter(Boolean)).size);
      setAllDepartments(
        ['All', ...Array.from(new Set(all.map((u: any) => u.department).filter(Boolean) as string[])).sort()]
      );
      /* keyed by the raw stored value so picking one matches the department filter exactly */
      const perDept = new Map<string, number>();
      all.forEach((u: any) => { if (u.department) perDept.set(u.department, (perDept.get(u.department) || 0) + 1); });
      setDeptBreakdown(
        Array.from(perDept, ([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      );
    } catch { /* non-critical */ }
  }

  /* -------------------------------- Actions -------------------------------- */

  const handleCardClick = (status: 'all' | 'verified' | 'pending') => {
    /* the search stays (it shows as a chip) */
    setStatusFilter(status);
    setCurrentPage(1);
    /* Smooth-scroll down to the table so clicking a KPI card jumps
       straight to the filtered results instead of leaving the user to
       scroll down past the header/KPI cards manually. */
    requestAnimationFrame(() => {
      tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  /* Picking a department from the Departments card's breakdown */
  const handleDeptPick = (name: string) => {
    setDepartment(name);
    setCurrentPage(1);
    setDeptPanelOpen(false);
    requestAnimationFrame(() => {
      tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const openEdit = (usr: any) => {
    setEditingUser(usr);
    setForm({
      name: usr.name || '',
      email: usr.email || '',
      department: usr.department || '',
      permissions: usr.permissions || '',
    });
    setNewPassword('');
    setConfirmPassword('');
    setFormError(null);
  };

  const handleSave = async () => {
    if (saving || !editingUser) return;
    if (!form.name.trim()) { setFormError('Name is required.'); return; }
    const deptProblem = departmentError(form.department);
    if (deptProblem) { setFormError(deptProblem); return; }
    if (newPassword && newPassword !== confirmPassword) {
      setFormError('New password and confirmation do not match.');
      return;
    }
    try {
      setSaving(true);
      setFormError(null);

      const payload: Record<string, any> = {
        name: form.name,
        email: form.email,
        department: canonicalDepartment(form.department),
        permissions: form.permissions,
        emailVisibility: true,
      };
      /* Only touch the password when the user actually typed one */
      if (newPassword) {
        payload.password = newPassword;
        payload.passwordConfirm = confirmPassword;
      }

      await pb.collection('users').update(editingUser.id, payload);

      setEditingUser(null);
      setNewPassword('');
      setConfirmPassword('');
      await Promise.all([loadData(currentPage), loadStats()]);
    } catch (err: any) {
      console.error('Save failed:', err);
      const status = err?.status;
      let message = err?.message || 'Failed to save this user. Please try again.';
      if (status === 401) message = 'Your session has expired — please sign in again.';
      else if (status === 403) {
        console.warn('[save] permission denied — check the Update rule on the "users" collection (PocketBase Admin → Collection → API Rules)');
        message = 'You don’t have permission to do this. Please ask your administrator.';
      }
      else if (status === 400 && newPassword) message = 'The new password wasn’t accepted — it may be too short. Please try a longer one.';
      setFormError(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (usr: any) => {
    setDeleteError(null);
    setDeleteTarget(usr);
  };

  /* SOFT DELETE — archive a full snapshot of the record into `deleted_records`
     first, then remove it from the `users` collection. If the archive step
     fails, the record is left untouched (nothing is lost). */
  const confirmDelete = async () => {
    if (!deleteTarget || deleteLoading) return;
    let failedStep: 'archive' | 'delete' = 'archive';

    try {
      setDeleteLoading(true);
      setDeleteError(null);

      const { id: originalId, ...recordData } = deleteTarget;

      await pb.collection(ARCHIVE_COLLECTION).create({
        original_collection: 'users',
        original_id: originalId,
        record_type: 'User',
        record_data: recordData,
        deleted_at: new Date().toISOString(),
      });

      failedStep = 'delete';
      await pb.collection('users').delete(deleteTarget.id);

      const deletedId = deleteTarget.id;
      setDeleteTarget(null);
      if (selectedUser?.id === deletedId) setSelectedUser(null);
      if (editingUser?.id === deletedId) setEditingUser(null);

      await Promise.all([loadData(currentPage), loadStats()]);
    } catch (err: any) {
      console.error('Delete failed:', err);
      const status = err?.status;
      const targetCollection = failedStep === 'archive' ? ARCHIVE_COLLECTION : 'users';

      let message = failedStep === 'archive'
        ? 'Failed to archive this record before deleting it. Please try again.'
        : 'This user was archived, but the delete step failed. Please try again.';

      if (status === 401) message = 'Your session has expired — please sign in again.';
      else if (status === 403) {
        // for the developer: the ${failedStep === 'archive' ? 'Create' : 'Delete'} API rule on this collection rejected it
        console.warn(`[delete] permission denied — check the ${failedStep === 'archive' ? 'Create' : 'Delete'} rule on the "${targetCollection}" collection (PocketBase Admin → Collection → API Rules)`);
        message = 'You don’t have permission to do this. Please ask your administrator.';
      } else if (status === 404) message = 'This user was not found — they may have already been deleted.';

      setDeleteError(message);
    } finally {
      setDeleteLoading(false);
    }
  };

  /* Page header per selected status — mirrors HEADER_CONFIG */
  const HEADER_CONFIG = {
    all:      { title: 'Users Directory', subtitle: 'Browse and manage all portal accounts', icon: Users, gradient: 'from-violet-500 to-indigo-600', glow: 'shadow-slate-900/5' },
    verified: { title: 'Approved users',  subtitle: 'Accounts approved in PocketBase',          icon: CheckCircle2, gradient: 'from-emerald-500 to-green-600', glow: 'shadow-emerald-600/20' },
    pending:  { title: 'Waiting for approval', subtitle: 'Approved in PocketBase only',        icon: AlertCircle, gradient: 'from-amber-500 to-orange-500',  glow: 'shadow-amber-600/20' },
  } as const;
  const header = HEADER_CONFIG[statusFilter];
  const HeaderIcon = header.icon;

  /* Pagination derived values */
  const safePage = Math.min(currentPage, totalPages);
  const paginationRange = getPaginationRange(safePage, totalPages);
  const start = users.length > 0 ? (currentPage - 1) * perPage + 1 : 0;
  const end = Math.min(currentPage * perPage, totalItems);

  const listKey = `${statusFilter}-${department}-${currentPage}-${debouncedSearch}-${perPage}-${sortKey}-${sortDir}`;

  /* what's narrowing the list right now — shown as removable chips */
  const activeChips: { key: string; label: string; clear: () => void }[] = [
    ...(statusFilter !== 'all' ? [{ key: 'status', label: statusFilter === 'verified' ? 'Approved' : 'Waiting for approval', clear: () => { setStatusFilter('all'); setCurrentPage(1); } }] : []),
    ...(department !== 'All' ? [{ key: 'dept', label: department, clear: () => { setDepartment('All'); setCurrentPage(1); } }] : []),
    ...(debouncedSearch ? [{ key: 'q', label: `“${debouncedSearch}”`, clear: () => { setSearchQuery(''); setDebouncedSearch(''); setCurrentPage(1); } }] : []),
  ];
  const clearAll = () => { setStatusFilter('all'); setDepartment('All'); setSearchQuery(''); setDebouncedSearch(''); setCurrentPage(1); };

  /* KPI cards — Total / Verified / Pending / Departments (mirrors STAT_CARDS) */
  const statCards = [
    { key: 'all' as const, label: 'Total Users', caption: 'All portal accounts', icon: Users,
      card: 'from-violet-100 to-purple-100', iconTint: 'text-violet-600',
      accent: 'from-violet-400 to-purple-500', count: totalCount, clickable: true },
    { key: 'verified' as const, label: 'Approved', caption: 'Can use the portal', icon: CheckCircle2,
      card: 'from-emerald-100 to-green-100', iconTint: 'text-emerald-600',
      accent: 'from-emerald-400 to-green-500', count: verifiedCount, clickable: true },
    { key: 'pending' as const, label: 'Waiting for approval', caption: 'Approve in PocketBase', icon: AlertCircle,
      card: 'from-amber-100 to-orange-100', iconTint: 'text-amber-600',
      accent: 'from-amber-400 to-orange-500', count: pendingCount, clickable: true },
    { key: 'depts' as const, label: 'Departments', caption: 'Distinct teams', icon: Building2,
      card: 'from-sky-100 to-blue-100', iconTint: 'text-sky-600',
      accent: 'from-sky-400 to-blue-500', count: deptCount, clickable: true },
  ];

  /* ------------------------------ Skeleton View ----------------------------- */

  if (loading && users.length === 0) {
    return (
      <div className="relative min-h-screen bg-ivory p-0">
        <AnimationStyles />
        <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
          <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-violet-300/40 blur-3xl hidden" />
          <div className="absolute -right-32 top-1/4 h-96 w-96 rounded-full bg-sky-300/30 blur-3xl hidden" />
        </div>

        <div className="relative mx-auto max-w-[1500px]">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="usr-skeleton h-9 w-9 !rounded-xl" />
              <div className="space-y-2">
                <div className="usr-skeleton h-4 w-32 !rounded-full" />
                <div className="usr-skeleton h-3 w-44 !rounded-full" />
              </div>
            </div>
            <div className="usr-skeleton h-10 w-40 !rounded-full" />
          </div>

          <div className="space-y-6 px-4 py-5 sm:px-8 sm:py-6 lg:px-10">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:gap-5">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="usr-skeleton h-[196px] !rounded-2xl" />
              ))}
            </div>

            <div className="usr-skeleton h-[76px] !rounded-2xl" />

            <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
              <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-4">
                <div className="usr-skeleton h-4 w-40 !rounded-full" />
                <div className="usr-skeleton h-5 w-12 !rounded-full" />
              </div>
              <div className="divide-y divide-slate-100">
                {[...Array(7)].map((_, i) => (
                  <div key={i} className="flex items-center gap-4 px-6 py-4">
                    <div className="usr-skeleton h-9 w-9 !rounded-full" />
                    <div className="flex-1 space-y-2">
                      <div className="usr-skeleton h-3.5 w-1/3 !rounded-full" />
                      <div className="usr-skeleton h-3 w-1/5 !rounded-full" />
                    </div>
                    <div className="usr-skeleton h-3.5 w-24 hidden md:block !rounded-full" />
                    <div className="usr-skeleton h-5 w-16 hidden md:block !rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------- Main View ------------------------------- */

  return (
    <div className="relative min-h-screen bg-ivory p-0">
      <AnimationStyles />

      {/* --------------------- Decorative ambient background --------------------- */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="usr-blob-a absolute -left-32 -top-32 h-96 w-96 rounded-full bg-violet-300/40 blur-3xl hidden" />
        <div className="usr-blob-b absolute -right-32 top-1/4 h-96 w-96 rounded-full bg-sky-300/30 blur-3xl hidden" />
        <div className="usr-blob-c absolute -bottom-32 left-1/3 h-96 w-96 rounded-full bg-fuchsia-300/25 blur-3xl hidden" />
      </div>

      <div className="relative mx-auto max-w-[1500px]">

        {/* ------------------------------- Content ------------------------------
            pb-24: room below the list so the round "Ask AI" button never covers the page buttons */}
        <div className="space-y-6 px-4 pb-24 pt-6 sm:px-8 lg:px-10">

          {/* ------------------------------ Page Header -----------------------------
              one heading (was a small "Users 2 · date" bar plus this title) */}
          <header className="usr-fade-up flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow-lg shadow-slate-900/5 ring-1 ring-inset ring-white/30">
                <Users className="h-6 w-6 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display truncate text-2xl font-medium tracking-tight text-slate-900 lg:text-[28px]">Users</h1>
                <p className="mt-0.5 text-sm text-slate-500">Who can sign in to the portal, and what they can do</p>
              </div>
            </div>
            <button
              onClick={() => setIsCreateOpen(true)}
              className="group inline-flex items-center justify-center gap-2 rounded-full bg-royal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-royal-900/15 transition-all duration-300 hover:-translate-y-0.5 hover:bg-royal-800 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4 transition-transform duration-300 group-hover:rotate-90" />
              New user
            </button>
          </header>

          {/* waiting for approval — approval is given in PocketBase only */}
          {pendingCount > 0 && (
            <div className="usr-fade-up flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 sm:flex-row sm:items-center">
              <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
              <p className="flex-1">
                <strong>{pendingCount} {pendingCount === 1 ? 'user is' : 'users are'} waiting for approval.</strong>{' '}
                Approval is given in PocketBase only: open the <span className="font-semibold">users</span> collection, open the user and turn on <span className="font-semibold">Verified</span>. This page updates when you refresh it.
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" onClick={() => handleCardClick('pending')}
                  className="rounded-full border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100">
                  Show them
                </button>
                {isAdmin && PB_ADMIN_USERS && (
                  <a href={PB_ADMIN_USERS} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">
                    Open PocketBase <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          )}

          {/* ------------------------------ Status Stats ------------------------------ */}
          <section className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:gap-5">
            {statCards.map((stat, i) => {
              const Icon = stat.icon;
              const active = stat.key === 'depts' ? deptPanelOpen : statusFilter === stat.key;
              const pct = totalCount > 0 ? Math.round((stat.count / totalCount) * 100) : 0;

              const inner = (
                <>
                  <span
                    aria-hidden
                    className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-white/50 hidden transition-transform duration-300 group-hover:scale-125"
                  />

                  <div className="relative flex items-start justify-between gap-3">
                    <p className="truncate pt-1.5 text-sm font-semibold text-slate-600">{stat.label}</p>
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/80 shadow-sm transition-transform duration-300 group-hover:scale-110 ${stat.iconTint}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>

                  <div className="relative mt-3 flex items-end justify-between gap-2">
                    <span className="font-display text-[2rem] font-medium leading-none text-slate-900">
                      <AnimatedNumber value={stat.count} />
                    </span>
                  </div>
                  <p className="relative mt-1.5 flex items-center gap-1 text-xs font-medium text-slate-500/80">
                    {stat.caption}
                    {stat.key === 'depts' && (
                      <ChevronRight className={`h-3 w-3 transition-transform duration-300 ${deptPanelOpen ? '-rotate-90' : 'rotate-90'}`} />
                    )}
                  </p>

                  {/* Animated share-of-total progress */}
                  <div className="relative mt-3.5 h-1.5 overflow-hidden rounded-full bg-white/60">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${stat.accent} transition-all duration-700 ease-out`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </>
              );

              const cls = `usr-fade-up group relative overflow-hidden rounded-2xl border border-stone-line bg-white p-5 text-left transition-all duration-300 hover:border-royal-200 hover:shadow-slate-900/[0.08] active:scale-[0.98] ring-1 ring-white/70 ${stat.card} ${
                active ? 'shadow-md shadow-slate-900/10' : ''
              } ${stat.clickable ? 'cursor-pointer' : 'cursor-default'}`;

              return stat.clickable ? (
                <button
                  key={stat.key}
                  onClick={() => stat.key === 'depts'
                    ? setDeptPanelOpen((o) => !o)
                    : handleCardClick(stat.key)}
                  aria-expanded={stat.key === 'depts' ? deptPanelOpen : undefined}
                  title={stat.key === 'pending' ? PENDING_HINT : undefined}
                  style={{ animationDelay: `${90 + i * 90}ms` }}
                  className={cls}
                >
                  {inner}
                </button>
              ) : (
                <div key={stat.key} style={{ animationDelay: `${90 + i * 90}ms` }} className={cls}>
                  {inner}
                </div>
              );
            })}
          </section>

          {/* ---------------- Departments breakdown (slides down from the KPI card) ---------------- */}
          <div
            className={`grid transition-all duration-500 ease-[cubic-bezier(.22,1,.36,1)] ${
              deptPanelOpen ? 'grid-rows-[1fr] opacity-100' : '-mt-6 grid-rows-[0fr] opacity-0'
            }`}
            aria-hidden={!deptPanelOpen}
          >
            <div className="overflow-hidden">
              <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-sky-100 lg:p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                      <Building2 className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-900">Users by department</p>
                      <p className="text-[11px] text-slate-400">Pick a department to filter the list below</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setDeptPanelOpen(false)}
                    tabIndex={deptPanelOpen ? 0 : -1}
                    title="Close"
                    className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {deptBreakdown.length === 0 ? (
                  <p className="rounded-2xl bg-slate-50 px-4 py-6 text-center text-xs text-slate-400">
                    No users have a department yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {deptBreakdown.map((d) => {
                      const cfg = getDeptConfig(d.name);
                      const share = totalCount > 0 ? Math.round((d.count / totalCount) * 100) : 0;
                      const selected = department === d.name;
                      return (
                        <button
                          key={d.name}
                          onClick={() => handleDeptPick(d.name)}
                          tabIndex={deptPanelOpen ? 0 : -1}
                          className={`group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left ring-1 ring-inset transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm ${
                            selected ? 'bg-sky-50 ring-sky-300' : 'bg-slate-50/70 ring-slate-100 hover:bg-white'
                          }`}
                        >
                          <span className={`h-2 w-2 shrink-0 rounded-full ${cfg.dot}`} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-800">{d.name}</p>
                            <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-200/70">
                              <div className={`h-full rounded-full bg-gradient-to-r ${cfg.accent}`} style={{ width: `${share}%` }} />
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600 ring-1 ring-inset ring-slate-200">
                            {d.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>


          {/* ------------------------------- Search Bar ----------------------------- */}
          <section className="usr-fade-up rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 lg:p-5" style={{ animationDelay: '420ms' }}>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative max-w-xl flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by name, email or department…"
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                  className="w-full rounded-full border border-slate-200 bg-slate-50/80 py-2.5 pl-11 pr-10 text-sm text-slate-900 placeholder-slate-400 transition-all duration-200 hover:border-slate-300 hover:bg-white focus:border-violet-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10"
                />
                {searchQuery && (
                  <button
                    onClick={() => { setSearchQuery(''); setDebouncedSearch(''); setCurrentPage(1); }}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 transition-all duration-200 hover:rotate-90 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Department dropdown */}
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  value={department}
                  onChange={(e) => { setDepartment(e.target.value); setCurrentPage(1); }}
                  aria-label="Department"
                  className="w-full cursor-pointer appearance-none rounded-full border border-slate-200 bg-slate-50/80 py-2.5 pl-11 pr-9 text-sm font-medium text-slate-700 transition-all duration-200 hover:border-slate-300 hover:bg-white focus:border-violet-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10 sm:w-48"
                >
                  {allDepartments.map((d) => (
                    <option key={d} value={d}>{d === 'All' ? 'All departments' : d}</option>
                  ))}
                </select>
                <ChevronRight className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 rotate-90 text-slate-400" />
              </div>
            </div>

            {/* what's narrowing the list */}
            {activeChips.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Showing</span>
                {activeChips.map((c) => (
                  <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-royal-50 py-1 pl-3 pr-1 text-xs font-semibold text-royal-700 ring-1 ring-inset ring-royal-600/15">
                    {c.label}
                    <button type="button" onClick={c.clear} aria-label={`Remove ${c.label}`} className="rounded-full p-0.5 text-royal-500 hover:bg-royal-100 hover:text-royal-800">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                {activeChips.length > 1 && (
                  <button type="button" onClick={clearAll} className="ml-1 text-xs font-semibold text-slate-500 underline-offset-2 hover:text-rose-600 hover:underline">
                    Clear all
                  </button>
                )}
              </div>
            )}
          </section>

          {/* --------------------------------- Table -------------------------------- */}
          <section ref={tableRef} className="usr-fade-up scroll-mt-4" style={{ animationDelay: '500ms' }}>
            {/* no overflow-hidden here — it would stop the column headings sticking while the page scrolls */}
            <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">

              {/* Table header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 lg:px-6">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                    <HeaderIcon className="h-4 w-4" />
                  </span>
                  <h3 className="truncate text-sm font-bold text-slate-900">{statusFilter === 'all' ? 'All users' : header.title}</h3>
                  {/* the count only when searching / filtering (the cards above already show the totals) */}
                  {(debouncedSearch || department !== 'All') && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-500">
                      {totalItems} found
                    </span>
                  )}
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-royal-500" />}
                </div>
              </div>

              {/* Column headers */}
              {/* one scrollbar: the page scrolls, the column headings stick to the top */}
              <div>
              <div className="sticky top-[61px] z-20 hidden grid-cols-12 gap-4 border-b border-slate-200/80 bg-slate-50/95 px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 backdrop-blur md:grid lg:top-0">
                <SortHead label="User" field="name" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="col-span-4" />
                <div className="col-span-2">Department</div>
                <div className="col-span-2" title="What the account can do — from its role / permissions">Access</div>
                <div className="col-span-2 text-center" title={PENDING_HINT}>Approval</div>
                <SortHead label="Added" field="created" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="col-span-1" />
                <div className="col-span-1 text-center">Actions</div>
              </div>

              <div className={`transition-opacity duration-300 ${loading ? 'pointer-events-none opacity-50' : ''}`}>
                {users.length === 0 && !loading ? (
                  /* Empty state */
                  <div className="usr-fade-in flex flex-col items-center justify-center py-20 text-center">
                    <div className="relative">
                      <div className="absolute inset-0 -m-3 rounded-2xl bg-violet-100/60 blur-xl" />
                      <div className={`usr-pop relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${header.gradient} shadow-lg ${header.glow}`}>
                        <User className="h-8 w-8 text-white" />
                      </div>
                    </div>
                    <h3 className="mt-5 text-base font-bold text-slate-800">No users found</h3>
                    <p className="mt-1 text-sm text-slate-500">Try adjusting your search, or create a new user.</p>
                    <button
                      onClick={() => setIsCreateOpen(true)}
                      className="mt-5 inline-flex items-center gap-2 rounded-full bg-royal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-royal-900/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-royal-800 active:scale-[0.98]"
                    >
                      <Plus className="h-4 w-4" /> New user
                    </button>
                  </div>
                ) : (
                  <div key={listKey} className="divide-y divide-slate-100">
                    {users.map((usr, idx) => {
                      const cfg = getDeptConfig(usr.department);
                      const av = avatarUrl(usr);
                      const isVerified = !!usr.verified;
                      const role = ROLE_BADGE[roleOf(usr)];
                      const rawAccess = [usr.role, Array.isArray(usr.permissions) ? usr.permissions.join(', ') : usr.permissions].filter(Boolean).join(' · ');

                      return (
                        <div
                          key={usr.id}
                          onClick={() => setSelectedUser(usr)}
                          className="usr-fade-up cursor-pointer"
                          style={{ animationDelay: `${Math.min(idx * 35, 350)}ms` }}
                        >
                          {/* Desktop row */}
                          <div className={`group relative hidden items-center gap-4 px-6 py-4 transition-colors duration-200 md:grid md:grid-cols-12 ${cfg.hoverRow}`}>
                            <span className={`absolute left-0 top-1/2 h-0 w-[3px] -translate-y-1/2 rounded-r bg-gradient-to-b transition-all duration-300 group-hover:h-2/3 ${cfg.accent}`} />

                            <div className="col-span-4 min-w-0">
                              <div className="flex items-center gap-3">
                                {av ? (
                                  <img src={av} alt={usr.name || 'User'} className="h-9 w-9 flex-shrink-0 rounded-full object-cover shadow-sm ring-2 ring-white" />
                                ) : (
                                  <div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-bold text-white shadow-sm ring-2 ring-white ${cfg.avatar}`}>
                                    {getInitials(usr.name)}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className={`truncate text-sm font-semibold text-slate-900 transition-colors ${cfg.nameHover}`}>
                                    <Highlight text={usr.name || 'Unnamed'} query={debouncedSearch} />
                                    {me?.id === usr.id && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 align-middle text-[10px] font-bold text-slate-500">You</span>}
                                  </p>
                                  {usr.email && usr.emailVisibility !== false && (
                                    <p className="truncate text-[11px] text-slate-400" title={usr.email}>
                                      <Highlight text={usr.email} query={debouncedSearch} />
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="col-span-2 flex items-center">
                              {usr.department && !canonicalDepartment(usr.department) ? (
                                /* made-up department from before the fixed list — flag it so an admin fixes it */
                                <span className="inline-flex items-center gap-1.5 truncate rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20"
                                  title={`"${usr.department}" isn't a valid department — edit this user to choose one`}>
                                  <AlertTriangle className="h-3 w-3 shrink-0" />
                                  <Highlight text={usr.department} query={debouncedSearch} />
                                </span>
                              ) : (
                                <span className={`inline-flex items-center gap-1.5 truncate rounded-full px-2.5 py-1 text-[11px] font-semibold ${cfg.badge}`} title={usr.department}>
                                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${cfg.dot}`} />
                                  <Highlight text={canonicalDepartment(usr.department) || '—'} query={debouncedSearch} />
                                </span>
                              )}
                            </div>

                            {/* Access: a plain role instead of "readwritedelete" (the stored value is in the tooltip) */}
                            <div className="col-span-2">
                              <span title={`${role.hint}${rawAccess ? ` — stored as: ${rawAccess}` : ''}`}
                                className={`inline-flex cursor-help items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${role.cls}`}>
                                {role.label}
                              </span>
                            </div>

                            <div className="col-span-2 flex justify-center">
                              {isVerified ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                  Approved
                                </span>
                              ) : (
                                <span title={PENDING_HINT} className="inline-flex cursor-help items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
                                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
                                  Waiting
                                </span>
                              )}
                            </div>

                            <div className="col-span-1 truncate text-xs tabular-nums text-slate-500" title={formatDate(usr.created)}>
                              {formatDay(usr.created)}
                            </div>

                            <div className="col-span-1 flex items-center justify-center">
                              <RowMenu name={usr.name || ''} onEdit={() => openEdit(usr)} onDelete={() => handleDelete(usr)} />
                            </div>
                          </div>

                          {/* Mobile card */}
                          <div className={`p-4 transition-colors duration-200 md:hidden ${cfg.hoverRow}`}>
                            <div className="flex items-start gap-3">
                              {av ? (
                                <img src={av} alt={usr.name || 'User'} className="h-10 w-10 flex-shrink-0 rounded-full object-cover shadow-sm ring-2 ring-white" />
                              ) : (
                                <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-bold text-white shadow-sm ring-2 ring-white ${cfg.avatar}`}>
                                  {getInitials(usr.name)}
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{usr.name || 'Unnamed'}</p>
                                  {isVerified ? (
                                    <span className="inline-flex flex-shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                      <span className="h-1 w-1 rounded-full bg-emerald-500" />Approved
                                    </span>
                                  ) : (
                                    <span title={PENDING_HINT} className="inline-flex flex-shrink-0 cursor-help items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                      <span className="h-1 w-1 rounded-full bg-amber-500" />Waiting
                                    </span>
                                  )}
                                </div>
                                {usr.emailVisibility !== false && usr.email && (
                                  <p className="mt-1 truncate text-xs text-slate-500">{usr.email}</p>
                                )}
                                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                                  {usr.department && (
                                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${cfg.badge}`}>
                                      <span className={`h-1 w-1 rounded-full ${cfg.dot}`} />{usr.department}
                                    </span>
                                  )}
                                  <span className={`rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset ${role.cls}`}>{role.label}</span>
                                </div>
                                <div className="mt-2.5 flex items-center gap-2">
                                  <RowMenu name={usr.name || ''} onEdit={() => openEdit(usr)} onDelete={() => handleDelete(usr)} />
                                </div>
                              </div>
                              <ChevronRight className="mt-1 h-4 w-4 flex-shrink-0 text-slate-300" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              </div>

              {/* Pagination — the count always shows; page buttons only when there's more than one page */}
              {totalItems > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                    <span>Rows per page</span>
                    <select
                      value={perPage}
                      onChange={(e) => { setPerPage(Number(e.target.value)); setCurrentPage(1); }}
                      className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 focus:border-violet-400 focus:outline-none"
                    >
                      {PER_PAGE_OPTIONS.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                    <span className="tabular-nums text-slate-400">
                      · {start}–{end} of {totalItems}
                    </span>
                  </div>

                  {totalPages > 1 && <div className="flex items-center gap-1">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={safePage === 1}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-violet-200 hover:text-violet-600 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    {paginationRange.map((p, idx) =>
                      p === 'dots' ? (
                        <span key={`dots-${idx}`} className="px-1 text-xs font-bold text-slate-400">…</span>
                      ) : (
                        <button
                          key={p}
                          onClick={() => setCurrentPage(p)}
                          className={`h-8 min-w-[2rem] rounded-lg px-2 text-xs font-bold tabular-nums transition-all duration-200 ${
                            p === safePage
                              ? 'bg-slate-900 text-white shadow-sm'
                              : 'border border-slate-200 text-slate-600 hover:border-violet-200 hover:text-violet-600'
                          }`}
                        >
                          {p}
                        </button>
                      )
                    )}

                    <button
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={safePage === totalPages}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-violet-200 hover:text-violet-600 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Next page"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* --------------------- Off-canvas: User detail --------------------- */}
      {selectedUser && (() => {
        const d = selectedUser;
        const cfg = getDeptConfig(d.department);
        const av = avatarUrl(d);
        return (
          <div className="fixed inset-0 z-50">
            <div
              className="usr-overlay absolute inset-0 bg-slate-900/20"
              onClick={() => setSelectedUser(null)}
            />

<aside className="usr-panel absolute right-0 top-0 flex h-full w-full flex-col overflow-y-auto bg-white shadow-2xl sm:max-w-xl lg:max-w-2xl">              <div className={`h-1.5 w-full bg-gradient-to-r ${cfg.gradient}`} />

              {/* Header */}
              <div className="border-b border-slate-100 px-5 py-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {av ? (
                      <img src={av} alt={d.name || 'User'} className="h-14 w-14 flex-shrink-0 rounded-2xl object-cover shadow-md ring-2 ring-white" />
                    ) : (
                      <div className={`flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-lg font-bold text-white shadow-md ${cfg.avatar}`}>
                        {getInitials(d.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="font-display truncate text-lg font-medium leading-snug text-slate-900">{d.name || 'Unnamed'}</h2>
                      <p className="truncate text-sm text-slate-500">{d.emailVisibility !== false ? d.email || '—' : 'email hidden'}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {d.department && (
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${cfg.badge}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
                            {d.department}
                          </span>
                        )}
                        {d.verified ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                            <CheckCircle2 className="h-3 w-3" /> Approved
                          </span>
                        ) : (
                          <span title={PENDING_HINT} className="inline-flex cursor-help items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
                            <AlertCircle className="h-3 w-3" /> Waiting for approval
                          </span>
                        )}
                        <span title={ROLE_BADGE[roleOf(d)].hint} className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${ROLE_BADGE[roleOf(d)].cls}`}>
                          {ROLE_BADGE[roleOf(d)].label}
                        </span>
                      </div>
                      {d.email && d.emailVisibility !== false && (
                        <a href={`mailto:${d.email}`}
                          className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full bg-royal-50 px-3 py-1.5 text-xs font-semibold text-royal-700 ring-1 ring-inset ring-royal-600/15 hover:bg-royal-100">
                          <Mail className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">Email {d.email}</span>
                        </a>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedUser(null)}
                    className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-400 transition-all hover:border-rose-200 hover:bg-rose-50 hover:text-rose-500 active:scale-90"
                    aria-label="Close panel"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 space-y-3 px-5 py-5">
                {[
                  { icon: Mail, tint: 'bg-emerald-50 text-emerald-600', label: 'Email', value: d.emailVisibility !== false ? (d.email || '—') : 'Email hidden', break: true },
                  { icon: Building2, tint: 'bg-sky-50 text-sky-600', label: 'Department', value: d.department || '—' },
                  { icon: Shield, tint: 'bg-violet-50 text-violet-600', label: 'Access', value: `${ROLE_BADGE[roleOf(d)].label} — ${ROLE_BADGE[roleOf(d)].hint}` },
                  { icon: Shield, tint: 'bg-slate-100 text-slate-600', label: 'Stored permissions', value: (Array.isArray(d.permissions) ? d.permissions.join(', ') : d.permissions) || '—' },
                  { icon: KeyRound, tint: 'bg-amber-50 text-amber-600', label: 'Approval', value: d.verified ? 'Approved' : 'Waiting — approve in PocketBase (users → this user → Verified)' },
                  { icon: RefreshCw, tint: 'bg-slate-100 text-slate-600', label: 'Created', value: formatDate(d.created) },
                  { icon: RefreshCw, tint: 'bg-slate-100 text-slate-600', label: 'Last Updated', value: formatDate(d.updated) },
                  { icon: User, tint: 'bg-indigo-50 text-indigo-600', label: 'User ID', value: d.id, mono: true },
                ].map((row) => {
                  const Icon = row.icon;
                  return (
                    <div key={row.label} className="group/tile rounded-2xl border border-slate-200/80 bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/[0.04]">
                      <div className="flex items-center gap-2">
                        <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${row.tint} transition-transform duration-300 group-hover/tile:scale-110`}>
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{row.label}</p>
                      </div>
                      <div className={`mt-2 text-sm font-semibold text-slate-900 ${row.mono ? 'font-mono text-xs' : ''} ${row.break ? 'break-all' : ''}`}>{row.value}</div>
                    </div>
                  );
                })}
              </div>

              {/* Footer actions */}
              <div className="sticky bottom-0 border-t border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => { setSelectedUser(null); openEdit(d); }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-royal-700 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-royal-900/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-royal-800 active:scale-[0.98]"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    onClick={() => handleDelete(d)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-600 transition-all duration-200 hover:-translate-y-0.5 hover:bg-rose-100 active:scale-[0.98]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            </aside>
          </div>
        );
      })()}

      {/* ------------------- Edit user off-canvas form ------------------- */}
      {editingUser && (
        <div className="fixed inset-0 z-50">
          <div
            className="usr-overlay absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => !saving && setEditingUser(null)}
          />

<aside className="usr-panel absolute right-0 top-0 flex h-full w-full flex-col overflow-y-auto bg-white shadow-2xl sm:max-w-xl lg:max-w-2xl">            <div className="h-1.5 w-full bg-gradient-to-r from-violet-500 to-indigo-500" />

            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Edit User</p>
                <h2 className="font-display mt-0.5 text-base font-medium text-slate-900">{editingUser.name || 'Unnamed'}</h2>
              </div>
              <button
                onClick={() => !saving && setEditingUser(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-400 transition-all hover:border-rose-200 hover:bg-rose-50 hover:text-rose-500 active:scale-90"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 px-5 py-5">
              {([
                ['name', 'Full Name *', 'text', 'e.g. Tejaswi Rao'],
                ['email', 'Email', 'email', 'name@company.com'],
                ['department', 'Department', 'select', 'Choose a department'],
                ['permissions', 'Permissions', 'text', 'e.g. admin / editor / viewer'],
              ] as const).map(([field, label, type, placeholder]) => (
                <div key={field}>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</label>
                  {type === 'select' ? (
                    /* fixed list (lib/departments); an old made-up value is shown so it can be replaced */
                    <select
                      value={canonicalDepartment(form.department) || form.department || ''}
                      onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                      className="w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-sm text-slate-900 transition-all focus:border-violet-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10"
                    >
                      <option value="">{placeholder}</option>
                      {form.department && !canonicalDepartment(form.department) && (
                        <option value={form.department}>⚠ {form.department} — not a valid department, choose another</option>
                      )}
                      {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  ) : (
                  <input
                    type={type}
                    value={form[field] || ''}
                    onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.value }))}
                    placeholder={placeholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition-all focus:border-violet-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10"
                  />
                  )}
                </div>
              ))}

              {/* Optional password reset */}
              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                <p className="mb-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-700">
                  <KeyRound className="h-3 w-3" />
                  Reset Password (optional)
                </p>
                <div className="space-y-3">
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password"
                    className="w-full rounded-xl border border-amber-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-400 focus:outline-none focus:ring-4 focus:ring-amber-500/10"
                  />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full rounded-xl border border-amber-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-400 focus:outline-none focus:ring-4 focus:ring-amber-500/10"
                  />
                </div>
              </div>

              {formError && (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-600">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                  {formError}
                </div>
              )}
            </div>

            {/* Footer — manual save only */}
            <div className="sticky bottom-0 border-t border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">
              <div className="flex gap-2">
                <button
                  onClick={() => setEditingUser(null)}
                  disabled={saving}
                  className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex flex-[2] items-center justify-center gap-1.5 rounded-full bg-royal-700 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-royal-900/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-royal-800 active:scale-[0.98] disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ------------------------- Delete confirmation ------------------------ */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="usr-overlay absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => !deleteLoading && setDeleteTarget(null)}
          />
          <div className="usr-modal relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
                <Trash2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900">Move to trash?</h3>
                <p className="mt-1 text-sm text-slate-500">
                  <span className="font-semibold text-slate-700">&ldquo;{deleteTarget.name || 'Unnamed'}&rdquo;</span> will be removed from this list and archived, so it can be recovered later if needed. They will no longer be able to sign in.
                </p>
              </div>
            </div>
            {deleteError && (
              <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-600">
                {deleteError}
              </div>
            )}
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleteLoading}
                className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleteLoading}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-rose-500/20 transition-all hover:bg-rose-600 active:scale-95 disabled:opacity-60"
              >
                {deleteLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                {deleteLoading ? 'Moving…' : 'Move to trash'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------- Create panel (your existing component) ------------------- */}
      {isCreateOpen && (
        <CreateUserPanel
          onSaved={() => {
            setIsCreateOpen(false);
            loadData(1);
            loadStats();
          }}
          onClose={() => setIsCreateOpen(false)}
        />
      )}
    </div>
  );
}