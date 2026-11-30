import { inject, Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { ApiClientService } from '../../../core/http/api-client.service';
import { isApiGuid } from '../../../core/http/is-api-guid';
import { AdminSafetyDirectoryItem, AdminSafetySummary, AdminSafetyTarget } from '../models/admin-safety-summary';

@Injectable({ providedIn: 'root' })
export class AdminSafetyApiService {
  private readonly api = inject(ApiClientService);

  listSessions(page: number) {
    return this.api.getBrowserAdminRead<{ items: readonly AdminSafetyDirectoryItem[]; hasNext: boolean }>(
      `/api/admin/safety/sessions?page=${page}`, 'group-trips.safety.read',
    );
  }

  getSessionSummary({ tripPlanId, sessionId }: AdminSafetyTarget, browser = false): Observable<AdminSafetySummary> {
    if (!isApiGuid(tripPlanId) || !isApiGuid(sessionId)) {
      return throwError(() => new TypeError('Trip plan and session IDs must be non-empty GUIDs.'));
    }

    const path = `/api/admin/safety/trips/${tripPlanId}/sessions/${sessionId}` as const;
    return browser ? this.api.getBrowserAdminRead(path, 'group-trips.safety.read') : this.api.getAdminRead(path);
  }
}
