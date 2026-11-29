import { InjectionToken } from '@angular/core';

export type AdminSessionState = 'blocked' | 'unknown' | 'signed-out';

// Module API access stays blocked until its browser permissions and policies are approved.
export const ADMIN_SESSION_STATE = new InjectionToken<AdminSessionState>('Admin session state', {
  providedIn: 'root',
  factory: () => 'blocked',
});
