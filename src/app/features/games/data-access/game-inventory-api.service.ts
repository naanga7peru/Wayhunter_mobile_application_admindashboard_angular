import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClientService } from '../../../core/http/api-client.service';
import { isApiGuid } from '../../../core/http/is-api-guid';

export const gameInventoryPermission = 'games.inventory.read';
export type GameStatus = 'Draft' | 'PendingApproval' | 'Published' | 'Rejected' | 'Expired' | 'Disabled';
const statuses: readonly string[] = ['Draft', 'PendingApproval', 'Published', 'Rejected', 'Expired', 'Disabled'];

export interface InventoryItem {
  readonly id: string;
  readonly title: string | null;
  readonly district: string | null;
  readonly creatorUserId: string;
  readonly creatorDisplayName: string | null;
  readonly status: GameStatus;
  readonly stageCount: number;
  readonly attemptCount: number;
  readonly hasWinner: boolean;
  readonly submittedAtUtc: string | null;
  readonly approvedAtUtc: string | null;
  readonly expiresAtUtc: string | null;
}

export interface InventoryPage {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalSearch: number;
  readonly statusCounts: readonly { readonly status: GameStatus; readonly count: number }[];
  readonly items: readonly InventoryItem[];
}

export interface InventoryDetail extends InventoryItem {
  readonly description: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly durationMinutes: number | null;
  readonly rejectionReason: string | null;
  readonly disabledReason: string | null;
  readonly isFlaggedForReview: boolean;
  readonly flagReason: string | null;
  readonly completedAttemptCount: number;
  readonly rejectedAttemptCount: number;
  readonly winner: null | {
    readonly playerUserId: string;
    readonly displayName: string | null;
    readonly attemptId: string;
    readonly approvedAtUtc: string;
  };
  readonly stages: readonly {
    readonly stepNumber: number;
    readonly textClues: readonly string[];
    readonly hasVerifiedPicture: boolean;
    readonly pictureMediaId: string | null;
  }[];
}

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const guid = (value: unknown): value is string => typeof value === 'string' && isApiGuid(value);
const optionalString = (value: unknown): value is string | null => value === null || typeof value === 'string';
const timestamp = (value: unknown): value is string | null =>
  value === null || (typeof value === 'string' && Number.isFinite(Date.parse(value)));
const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const status = (value: unknown): value is GameStatus => typeof value === 'string' && statuses.includes(value);

export function validItem(value: unknown): value is InventoryItem {
  return object(value) && guid(value['id']) && optionalString(value['title']) &&
    optionalString(value['district']) && typeof value['creatorUserId'] === 'string' &&
    value['creatorUserId'].length > 0 && optionalString(value['creatorDisplayName']) &&
    status(value['status']) && count(value['stageCount']) && count(value['attemptCount']) &&
    typeof value['hasWinner'] === 'boolean' && timestamp(value['submittedAtUtc']) &&
    timestamp(value['approvedAtUtc']) && timestamp(value['expiresAtUtc']);
}

export function validPage(value: unknown): value is InventoryPage {
  return object(value) && count(value['page']) && (value['page'] as number) >= 1 &&
    count(value['pageSize']) && (value['pageSize'] as number) >= 1 &&
    (value['pageSize'] as number) <= 50 && count(value['total']) && count(value['totalSearch']) &&
    Array.isArray(value['items']) && value['items'].length <= value['pageSize'] &&
    value['items'].every(validItem) && Array.isArray(value['statusCounts']) &&
    value['statusCounts'].every((entry: unknown) => object(entry) && status(entry['status']) && count(entry['count']));
}

export function validDetail(value: unknown): value is InventoryDetail {
  return validItem(value) && object(value) && optionalString(value['description']) &&
    (value['latitude'] === null || typeof value['latitude'] === 'number' &&
      Number.isFinite(value['latitude']) && Math.abs(value['latitude']) <= 90) &&
    (value['longitude'] === null || typeof value['longitude'] === 'number' &&
      Number.isFinite(value['longitude']) && Math.abs(value['longitude']) <= 180) &&
    (value['durationMinutes'] === null || count(value['durationMinutes'])) &&
    optionalString(value['rejectionReason']) && optionalString(value['disabledReason']) &&
    optionalString(value['flagReason']) && typeof value['isFlaggedForReview'] === 'boolean' &&
    count(value['completedAttemptCount']) && count(value['rejectedAttemptCount']) &&
    (value['winner'] === null || object(value['winner']) &&
      typeof value['winner']['playerUserId'] === 'string' &&
      optionalString(value['winner']['displayName']) && guid(value['winner']['attemptId']) &&
      timestamp(value['winner']['approvedAtUtc'])) &&
    Array.isArray(value['stages']) && value['stages'].length === value['stageCount'] &&
    value['stages'].every((stage: unknown) => object(stage) && count(stage['stepNumber']) &&
      (stage['stepNumber'] as number) >= 1 && Array.isArray(stage['textClues']) &&
      stage['textClues'].every((text: unknown) => typeof text === 'string') &&
      typeof stage['hasVerifiedPicture'] === 'boolean' &&
      (stage['pictureMediaId'] === null || guid(stage['pictureMediaId'])) &&
      stage['hasVerifiedPicture'] === (stage['pictureMediaId'] !== null));
}

@Injectable({ providedIn: 'root' })
export class GameInventoryApiService {
  private readonly api = inject(ApiClientService);

  list(page: number, pageSize: number, search: string, statusFilter: string): Observable<InventoryPage> {
    const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (search) query.set('search', search);
    if (statusFilter) query.set('status', statusFilter);
    return this.api.getBrowserAdminRead<unknown>(
      `/api/admin/games/inventory?${query}`, gameInventoryPermission,
    ).pipe(map(value => {
      if (!validPage(value) || value.page !== page || value.pageSize !== pageSize) {
        throw new Error('Invalid game inventory response.');
      }
      return value;
    }));
  }

  detail(id: string): Observable<InventoryDetail> {
    if (!isApiGuid(id)) throw new Error('Invalid game ID.');
    return this.api.getBrowserAdminRead<unknown>(
      `/api/admin/games/inventory/${encodeURIComponent(id)}`, gameInventoryPermission,
    ).pipe(map(value => {
      if (!validDetail(value) || value.id.toLowerCase() !== id.toLowerCase()) {
        throw new Error('Invalid game detail response.');
      }
      return value;
    }));
  }

  picture(gameId: string, step: number, mediaId: string): Observable<Blob> {
    if (!isApiGuid(gameId) || !isApiGuid(mediaId) || !Number.isSafeInteger(step) || step < 1) {
      throw new Error('Invalid picture reference.');
    }
    return this.api.getBrowserAdminBlob(
      `/api/admin/games/inventory/${encodeURIComponent(gameId)}/stages/${step}/pictures/${encodeURIComponent(mediaId)}`,
      gameInventoryPermission,
    );
  }
}
