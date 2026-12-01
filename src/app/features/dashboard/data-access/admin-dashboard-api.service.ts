import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, throwError, timeout } from 'rxjs';
import { normalizeApiError } from '../../../core/http/api-error';

export const DASHBOARD_OVERVIEW_PERMISSION = 'dashboard.overview.read';

export interface AdminDashboardOverview {
  readonly activeVerifiedAccounts: number;
  readonly activeTrips: number;
}

@Injectable({ providedIn: 'root' })
export class AdminDashboardApiService {
  private readonly http = inject(HttpClient);

  readOverview() {
    return this.http.get<AdminDashboardOverview>('/api/admin/dashboard/overview', { withCredentials: true }).pipe(
      timeout(10_000),
      map(result => {
        if (!result || ![result.activeVerifiedAccounts, result.activeTrips]
          .every(value => Number.isSafeInteger(value) && value >= 0)) {
          throw new Error('Invalid Dashboard overview response.');
        }
        return result;
      }),
      catchError(error => throwError(() => normalizeApiError(error))),
    );
  }
}
