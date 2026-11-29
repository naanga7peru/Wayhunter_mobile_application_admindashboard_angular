import { hasInitiatingAdminAccess } from './admin-write-context';

const permission = 'advertisements.status.write';
const active = () => ({
  userId: 'initiating-admin',
  expiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
  permissions: [permission],
});

describe('initiating Admin write context', () => {
  it('accepts a current Admin with the exact write grant', () => {
    expect(hasInitiatingAdminAccess(active(), 'initiating-admin', permission)).toBe(true);
  });

  it('rejects another Admin after a session refresh', () => {
    expect(hasInitiatingAdminAccess({ ...active(), userId: 'second-admin' }, 'initiating-admin', permission)).toBe(false);
  });

  it('rejects revocation, expired sessions and missing sessions', () => {
    expect(hasInitiatingAdminAccess({ ...active(), permissions: [] }, 'initiating-admin', permission)).toBe(false);
    expect(hasInitiatingAdminAccess({ ...active(), expiresAtUtc: new Date(0).toISOString() }, 'initiating-admin', permission)).toBe(false);
    expect(hasInitiatingAdminAccess(null, 'initiating-admin', permission)).toBe(false);
  });
});
