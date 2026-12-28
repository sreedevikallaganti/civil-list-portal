import { describe, expect, it } from 'vitest';
import { ROLE_SPEC, roleOf } from '@/lib/roles';
// the PocketBase rules are built from this module (scripts/multi-tenant-pocketbase.mjs)
import * as rules from '../../../scripts/lib/roleRules.mjs';

const ROLES = ['', 'Admin', 'Super Admin', 'superadmin', 'Administrator', 'Administration', 'Editor', 'Viewer',
  'Read only', 'read-only', 'View only', 'viewonly', 'Superuser', 'Manager', 'Admin, Viewer', 'Editor (read only)'];
const PERMS: unknown[] = ['', null, undefined, 'admin', 'viewer', 'read only', 'View, Edit, Delete', 'Read/Write',
  'Administration', 'admin, viewer', [], ['read', 'write', 'delete'], ['read', 'write', 'delete', 'admin'], ['read', 'only'], ['viewer']];

describe('app roles and PocketBase rules agree', () => {
  it('use the same word lists', () => {
    expect(ROLE_SPEC).toEqual(rules.ROLE_SPEC);
  });

  it.each(ROLES.flatMap((role) => PERMS.map((permissions) => [role, permissions] as const)))(
    'role %j, permissions %j', (role, permissions) => {
      const user = { role, permissions };
      const r = roleOf(user);
      expect(rules.evaluate(rules.ADMIN_EXPR, user)).toBe(r === 'admin');
      expect(rules.evaluate(rules.WRITER_EXPR, user)).toBe(r !== 'viewer');
    });

  it('the mismatches from the audit are gone', () => {
    // "Read only" role: read-only in the app AND in PocketBase
    expect(rules.evaluate(rules.WRITER_EXPR, { role: 'Read only', permissions: '' })).toBe(false);
    // a Viewer with "admin" permissions: not an admin anywhere
    expect(rules.evaluate(rules.ADMIN_EXPR, { role: 'Viewer', permissions: 'admin' })).toBe(false);
    // an Admin with "viewer" permissions: can still write
    expect(rules.evaluate(rules.WRITER_EXPR, { role: 'Admin', permissions: 'viewer' })).toBe(true);
  });

  it('renders guarded PocketBase rules', () => {
    expect(rules.WRITER_RULE).toContain('@request.auth.role ~ "admin"');
    expect(rules.WRITER_RULE).toContain('(@request.auth.permissions = null || @request.auth.permissions = "" || @request.auth.permissions !~ "viewer")');
    expect(rules.ADMIN_RULE).toContain('@request.auth.role !~ "administration"');
  });
});
