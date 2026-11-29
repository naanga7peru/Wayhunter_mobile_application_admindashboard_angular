import type { AdminBrowserSession } from './admin-browser-auth.service';

/** Never attribute a pending browser write to a new or expired Admin session. */
export function hasInitiatingAdminAccess(
  session: AdminBrowserSession | null | undefined, actor: string, permission: string,
): boolean {
  return Boolean(session && session.userId === actor &&
    session.permissions.includes(permission) && Date.parse(session.expiresAtUtc) > Date.now());
}
