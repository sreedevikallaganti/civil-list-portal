// lib/roles.ts — one place that turns a PocketBase user into a role.
//
//   admin   → everything, incl. (re)connecting the Google account
//   editor  → create / edit / reschedule / delete meetings, send invites
//   viewer  → read-only
//
// 1. The users.role field decides first ("Admin", "Super Admin", "Editor", "Viewer", "Read only" …).
// 2. If it names none of them, users.permissions decides. It may be text ("admin, viewer")
//    or a list (["read", "write", "delete", "admin"]).
//    Only an explicit "viewer" / "view only" / "read only" makes an account read-only —
//    values like "View, Edit, Delete" or "Read/Write" are full access. Anything that isn't
//    clearly admin or viewer counts as editor, so existing accounts keep working.
// "Administration" (a department name) never grants admin.
// PocketBase "_superusers" accounts (database owners) are always admin.
//
// ⚠ The PocketBase API rules make the very same decision (scripts/lib/roleRules.mjs builds them
//   from the same word lists) — change ROLE_SPEC in both files together; a test checks they match.

export type Role = 'admin' | 'editor' | 'viewer';

type RoleSource = { role?: unknown; permissions?: unknown; collectionName?: unknown } | null | undefined;

/** same lists as scripts/lib/roleRules.mjs — "contains" matching, like PocketBase's `~` */
export const ROLE_SPEC: Record<Role, { include: string[]; exclude: string[] }> = {
  admin: {
    include: ['admin', 'superuser', 'super user', 'super-user', 'super_user'],
    exclude: ['administration'],
  },
  viewer: {
    include: ['viewer', 'read only', 'read-only', 'read_only', 'readonly', 'view only', 'view-only', 'view_only', 'viewonly'],
    exclude: [],
  },
  editor: { include: ['editor'], exclude: [] },
};

// lists are compared as JSON text — how PocketBase sees a JSON field
const text = (v: unknown) =>
  (v === null || v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v)).toLowerCase();

const names = (t: string, role: Role) =>
  ROLE_SPEC[role].include.some((p) => t.includes(p)) && !ROLE_SPEC[role].exclude.some((p) => t.includes(p));

export function roleOf(user: RoleSource): Role {
  // PocketBase's own owner accounts (signed in through the same login) have full access
  if (user?.collectionName === '_superusers') return 'admin';

  const role = text(user?.role);
  if (names(role, 'admin')) return 'admin';
  if (names(role, 'viewer')) return 'viewer';
  if (names(role, 'editor')) return 'editor';

  const p = text(user?.permissions);
  if (names(p, 'admin')) return 'admin';
  if (names(p, 'viewer')) return 'viewer';
  return 'editor';
}

export const canEdit = (user: RoleSource) => roleOf(user) !== 'viewer';
export const canManageIntegrations = (user: RoleSource) => roleOf(user) === 'admin';
/** deleting from the shared officer directory (every organisation uses it) — admins only */
export const canDeleteDirectory = (user: RoleSource) => roleOf(user) === 'admin';
