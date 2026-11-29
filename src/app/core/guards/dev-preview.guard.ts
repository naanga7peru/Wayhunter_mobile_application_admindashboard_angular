import { isDevMode, inject } from '@angular/core';
import { CanActivateChildFn, CanMatchFn, Router } from '@angular/router';
import { AdminBrowserAuthService } from '../auth/admin-browser-auth.service';

// Preview has *no sensitive data*. Production builds redirect to login.
export const devPreviewGuard: CanMatchFn = () =>
  isDevMode() ? true : inject(Router).parseUrl('/login');

export const authRequiredGuard: CanMatchFn & CanActivateChildFn = () => {
  const router = inject(Router);
  return inject(AdminBrowserAuthService).verify().then(allowed => allowed || router.parseUrl('/login'));
};
