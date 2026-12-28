// scripts/lib/roleRules.mjs — ONE definition of admin / editor / viewer, shared by
//   • the app            src/lib/roles.ts (roleOf) — must match ROLE_SPEC below (a test checks it)
//   • PocketBase rules   scripts/multi-tenant-pocketbase.mjs (ADMIN_RULE, WRITER_RULE)
//
// The rule is the same on both sides:
//   1. users.role decides first: admin, else viewer, else editor — if it names one of them
//   2. otherwise users.permissions decides: admin, else viewer, else editor
// A word "matches" when the text CONTAINS one of its `include` fragments and none of its
// `exclude` fragments (case-insensitive) — exactly what PocketBase's `~` / `!~` operators test.
// Lists (JSON fields) are compared as their JSON text, as PocketBase sees them.

export const ROLE_SPEC = {
  admin: {
    include: ['admin', 'superuser', 'super user', 'super-user', 'super_user'],
    exclude: ['administration'], // a department name, never a role
  },
  viewer: {
    include: ['viewer', 'read only', 'read-only', 'read_only', 'readonly', 'view only', 'view-only', 'view_only', 'viewonly'],
    exclude: [],
  },
  editor: { include: ['editor'], exclude: [] },
};

/* ── a tiny expression tree, rendered as a PocketBase rule or evaluated in JS (tests) ── */
const like = (field, p) => ({ like: [field, p] });
const notLike = (field, p) => ({ notLike: [field, p] });
const and = (...xs) => ({ and: xs });
const or = (...xs) => ({ or: xs });

/** field matches the word */
const is = (field, word) => {
  const { include, exclude } = ROLE_SPEC[word];
  return exclude.length ? and(or(...include.map((p) => like(field, p))), ...exclude.map((p) => notLike(field, p)))
    : or(...include.map((p) => like(field, p)));
};
/** field does not match the word */
const isNot = (field, word) => {
  const { include, exclude } = ROLE_SPEC[word];
  const none = and(...include.map((p) => notLike(field, p)));
  return exclude.length ? or(none, ...exclude.map((p) => like(field, p))) : none;
};

// role names admin → admin; else role names nothing (no viewer, no editor) and permissions say admin
export const ADMIN_EXPR = or(
  is('role', 'admin'),
  and(isNot('role', 'viewer'), isNot('role', 'editor'), is('permissions', 'admin')),
);
// everyone except an effective viewer:
//   role admin  ·  or role isn't viewer and (role editor · or permissions admin · or permissions not viewer)
export const WRITER_EXPR = or(
  is('role', 'admin'),
  and(isNot('role', 'viewer'), or(is('role', 'editor'), is('permissions', 'admin'), isNot('permissions', 'viewer'))),
);

/* PocketBase: `x !~ "a"` is false when the field is empty / null (JSON), so "doesn't contain"
   also accepts an empty field explicitly. */
export function render(e) {
  if (e.like) return `@request.auth.${e.like[0]} ~ "${e.like[1]}"`;
  if (e.notLike) {
    const f = `@request.auth.${e.notLike[0]}`;
    return `(${f} = null || ${f} = "" || ${f} !~ "${e.notLike[1]}")`;
  }
  const parts = (e.and || e.or).map(render);
  if (parts.length === 1) return parts[0];
  return `(${parts.join(e.and ? ' && ' : ' || ')})`;
}

/** what PocketBase would decide for this user (tests) */
export function evaluate(e, user) {
  const text = (f) => {
    const v = user?.[f];
    if (v === null || v === undefined) return '';
    return (typeof v === 'string' ? v : JSON.stringify(v)).toLowerCase();
  };
  if (e.like) return text(e.like[0]).includes(e.like[1]);
  if (e.notLike) return !text(e.notLike[0]).includes(e.notLike[1]);
  return e.and ? e.and.every((x) => evaluate(x, user)) : e.or.some((x) => evaluate(x, user));
}

export const ADMIN_RULE = render(ADMIN_EXPR);
export const WRITER_RULE = render(WRITER_EXPR);
