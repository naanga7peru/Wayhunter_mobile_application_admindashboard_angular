import { inject, Injectable } from '@angular/core';
import { map, throwError } from 'rxjs';
import { adminPageQuery, adminRecord, decodeAdminPage, isDate } from '../../../core/http/admin-catalog-read';
import { ApiClientService } from '../../../core/http/api-client.service';
import { isApiGuid } from '../../../core/http/is-api-guid';

export const HAZARD_CATALOG_PERMISSION = 'hazards.read';

export const hazardStatuses = { 1: 'Reported', 2: 'Verified', 3: 'Resolved', 4: 'Expired' } as const;
const route = '/api/admin/hazards';

// The browser catalog LIST intentionally omits reporter identity, precise
// coordinates, and the free-text description. Do not require detail-only fields.
function decodeHazardList(value: unknown) {
  const { hazardId, status, reportedAtUtc, photoCapturedAtUtc, expiresAtUtc, hasPhotoEvidence } = adminRecord(value);
  if (typeof hazardId !== 'string' || !isApiGuid(hazardId) ||
      (status !== 1 && status !== 2 && status !== 3 && status !== 4) ||
      !isDate(reportedAtUtc) || !isDate(photoCapturedAtUtc) || !isDate(expiresAtUtc) ||
      typeof hasPhotoEvidence !== 'boolean') {
    throw new TypeError('Invalid hazard list item.');
  }
  return { hazardId, status: hazardStatuses[status], reportedAtUtc, photoCapturedAtUtc,
    expiresAtUtc, hasPhotoEvidence };
}

// An exact-resource detail request returns the full AdminHazardDto.
function decodeHazardDetail(value: unknown) {
  const list = decodeHazardList(value);
  const { reporterUserId, latitude, longitude, description, canModerate } = adminRecord(value);
  if (typeof reporterUserId !== 'string' || !reporterUserId.trim() ||
      !isCoordinate(latitude, 90) || !isCoordinate(longitude, 180) ||
      (description !== null && typeof description !== 'string') || typeof canModerate !== 'boolean') {
    throw new TypeError('Invalid hazard detail.');
  }
  return { ...list, reporterUserId, latitude, longitude, description, canModerate };
}

function isCoordinate(value: unknown, limit: number): value is number | null {
  return value === null || (typeof value === 'number' && Math.abs(value) <= limit);
}

@Injectable({ providedIn: 'root' })
export class AdminHazardCatalogApi {
  private readonly api = inject(ApiClientService);
  // The required scope is always known. adminCatalogRead and ApiClientService
  // independently check the current session before allowing either GET.
  readonly permission = HAZARD_CATALOG_PERMISSION;

  list(page: number, status: string) {
    const query = adminPageQuery(page);
    if (status) query.set('status', status);
    return this.api.getBrowserAdminRead<unknown>(`${route}?${query}`, this.permission).pipe(
      map(value => decodeAdminPage(value, page, decodeHazardList)),
    );
  }

  detail(hazardId: string) {
    if (!isApiGuid(hazardId)) return throwError(() => new TypeError('Invalid hazard ID.'));
    return this.api.getBrowserAdminRead<unknown>(`${route}/${hazardId}`, this.permission).pipe(
      map(value => {
        const hazard = decodeHazardDetail(value);
        if (hazard.hazardId.toLowerCase() !== hazardId.toLowerCase()) throw new TypeError('Unexpected hazard ID.');
        return hazard;
      }),
    );
  }

  photo(hazardId: string) {
    if (!isApiGuid(hazardId)) return throwError(() => new TypeError('Invalid hazard ID.'));
    return this.api.getBrowserAdminBlob(`${route}/${hazardId}/photo`, this.permission);
  }
}
