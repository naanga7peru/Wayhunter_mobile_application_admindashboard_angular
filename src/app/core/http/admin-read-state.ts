import { computed, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { catchError, map, Observable, of, startWith, switchMap } from 'rxjs';
import { AdminBrowserAuthService } from '../auth/admin-browser-auth.service';
import { AdminReadBlockedError } from './api-client.service';
import { ApiError } from './api-error';

type ProtectedRead<T> =
  | { readonly kind: 'loading' | 'denied' | 'unavailable' | 'error' }
  | { readonly kind: 'ready'; readonly data: T };

export function adminReadState<T>(read: Observable<T>): Observable<ProtectedRead<T>> {
  return read.pipe(
    map(data => ({ kind: 'ready', data }) as const),
    startWith({ kind: 'loading' } as const),
    catchError(error => {
      if (error instanceof AdminReadBlockedError ||
          (error instanceof ApiError && (error.status === 401 || error.status === 403))) {
        return of({ kind: 'denied' } as const);
      }
      return of({ kind: error instanceof ApiError && [0, 404, 503].includes(error.status)
        ? 'unavailable' : 'error' } as const);
    }),
  );
}

export function scopedAdminRead<T>(
  permission: string, read: Observable<T>, refresh: Observable<void>,
): Observable<ProtectedRead<T>> {
  const auth = inject(AdminBrowserAuthService);
  const subject = computed(() => {
    const session = auth.session();
    return session?.permissions.includes(permission) ? session.userId : null;
  });
  return toObservable(subject).pipe(
    switchMap(userId => userId
      ? refresh.pipe(startWith(undefined), switchMap(() => adminReadState(read)))
      : of({ kind: 'denied' } as const)),
    startWith({ kind: 'loading' } as const),
  );
}
