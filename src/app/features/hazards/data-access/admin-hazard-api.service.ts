import { inject, Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { ApiClientService } from '../../../core/http/api-client.service';
import { isApiGuid } from '../../../core/http/is-api-guid';
import { HazardWarningDto, ResolveTripHazardRequest } from '../models/hazard-actions';

export const HAZARD_MODERATION_PERMISSION = 'hazards.moderation.write';

export interface BrowserHazardModerationResult {
  readonly hazardId: string;
  readonly status: 1 | 2 | 3 | 4;
  readonly verifiedAtUtc: string | null;
  readonly resolvedAtUtc: string | null;
  readonly resolutionReason: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminHazardApiService {
  private readonly api = inject(ApiClientService);

  verify(hazardId: string): Observable<HazardWarningDto> {
    return this.api.postAdminHazardAction<HazardWarningDto>(
      hazardId, 'verify', null
    );
  }

  resolve(
    hazardId: string,
    request: ResolveTripHazardRequest
  ): Observable<HazardWarningDto> {
    const reason = request?.reason;

    if (typeof reason !== 'string' || !reason.trim()) {
      return throwError(
        () => new TypeError('A resolution reason is required.')
      );
    }

    return this.api.postAdminHazardAction<HazardWarningDto>(
      hazardId, 'resolve', { reason }
    );
  }

  verifyBrowser(
    hazardId: string
  ): Observable<BrowserHazardModerationResult> {
    if (!isApiGuid(hazardId)) {
      return throwError(
        () => new TypeError('Invalid hazard ID.')
      );
    }

    return this.api.postBrowserAdminWrite<BrowserHazardModerationResult>(
      `/api/admin/hazards/${hazardId}/moderation/verify`,
      {},
      HAZARD_MODERATION_PERMISSION
    );
  }

  resolveBrowser(
    hazardId: string,
    reason: string
  ): Observable<BrowserHazardModerationResult> {
    const normalizedReason = reason?.trim();

    if (!isApiGuid(hazardId)) {
      return throwError(
        () => new TypeError('Invalid hazard ID.')
      );
    }

    if (!normalizedReason || normalizedReason.length > 500) {
      return throwError(
        () => new TypeError('Enter a valid resolution reason.')
      );
    }

    return this.api.postBrowserAdminWrite<BrowserHazardModerationResult>(
      `/api/admin/hazards/${hazardId}/moderation/resolve`,
      { reason: normalizedReason },
      HAZARD_MODERATION_PERMISSION
    );
  }
}
