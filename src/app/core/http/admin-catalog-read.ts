import { computed, inject, Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, Observable, of, startWith, switchMap, TimeoutError } from 'rxjs';
import { AdminBrowserAuthService } from '../auth/admin-browser-auth.service';
import { AdminReadBlockedError } from './api-client.service';
import { ApiError } from './api-error';

export interface AdminPage<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalCount: number;
}

export const adminPageSize = 20;

export function adminPageQuery(page: number): URLSearchParams {
  return new URLSearchParams({ page: String(page), pageSize: String(adminPageSize) });
}

export function decodeAdminPage<T>(value: unknown, page: number, decode: (row: unknown) => T): AdminPage<T> {
  const row = adminRecord(value);
  const { items, totalCount } = row;
  if (!Array.isArray(items) || row['page'] !== page || row['pageSize'] !== adminPageSize ||
      !isCount(totalCount) || items.length > adminPageSize ||
      (items.length > 0 && (page - 1) * adminPageSize + items.length > totalCount)) {
    throw new TypeError('Invalid Admin page.');
  }
  return { items: items.map(decode), page, pageSize: adminPageSize, totalCount };
}

export function adminRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Invalid Admin record.');
  }
  return value as Record<string, unknown>;
}

export function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

export function hasNextAdminPage(page: AdminPage<unknown>): boolean {
  return page.page * page.pageSize < page.totalCount;
}

type ReadFailure = 'idle' | 'loading' | 'invalid' | 'unauthorized' | 'denied' | 'missing' | 'conflict' | 'unavailable' | 'network' | 'error';
type ReadState<T> = { readonly kind: ReadFailure } | { readonly kind: 'ready'; readonly data: T };

export function adminCatalogRead<T>(
  permission: string | null | Signal<string | null>,
  request: () => (() => Observable<T>) | null,
  distinguishMissing = false,
): Signal<ReadState<T>> {
  const auth = inject(AdminBrowserAuthService);
  const context = computed(() => ({ fetch: request(), session: auth.session(), permission: typeof permission === 'function' ? permission() : permission }));
  const result = toSignal(toObservable(context).pipe(
    switchMap(current => {
      const { fetch, session } = current;
      const read = (): Observable<ReadState<T>> => {
        if (!fetch) return of({ kind: 'idle' });
        if (!current.permission) return of({ kind: 'unavailable' });
        if (!session || Date.parse(session.expiresAtUtc) <= Date.now()) return of({ kind: 'unauthorized' });
        if (!session.permissions.includes(current.permission)) return of({ kind: 'denied' });

        return fetch().pipe(
          map(data => ({ kind: 'ready', data }) as const),
          startWith({ kind: 'loading' } as const),
          catchError(error => {
            if (error instanceof AdminReadBlockedError) return of({ kind: 'denied' } as const);
            if (error instanceof TimeoutError) return of({ kind: 'network' } as const);
            switch (error instanceof ApiError ? error.status : undefined) {
              case 400: return of({ kind: 'invalid' } as const);
              case 401:
                auth.invalidateReadSession(session);
                return of({ kind: 'unauthorized' } as const);
              case 403: return of({ kind: 'denied' } as const);
              case 404: return of({ kind: distinguishMissing ? 'missing' : 'unavailable' } as const);
              case 409: return of({ kind: 'conflict' } as const);
              case 0: return of({ kind: 'network' } as const);
              case 503: return of({ kind: 'unavailable' } as const);
              default: return of({ kind: 'error' } as const);
            }
          }),
        );
      };
      return read().pipe(map(state => ({ current, state })));
    }),
  ));
  return computed(() => {
    const current = context();
    if (!current.fetch) return { kind: 'idle' };
    if (!current.permission) return { kind: 'unavailable' };
    if (!current.session || Date.parse(current.session.expiresAtUtc) <= Date.now()) return { kind: 'unauthorized' };
    if (!current.session.permissions.includes(current.permission)) return { kind: 'denied' };
    const loaded = result();
    return loaded?.current === current ? loaded.state : { kind: 'loading' };
  });
}

export const adminCatalogMessages = {
  idle: '',
  loading: 'Loadingâ€¦',
  invalid: 'The server rejected this request.',
  unauthorized: 'Your Admin session is required. Sign in again.',
  denied: 'Access denied for this Admin resource.',
  missing: 'The requested record was not found.',
  conflict: 'The request conflicts with the current record state. Refresh and try again.',
  network: 'The service could not be reached. Check your connection and try again.',
  error: 'The response could not be loaded.',
};
