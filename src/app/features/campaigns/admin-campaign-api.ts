import { inject, Injectable } from '@angular/core';
import { map, throwError } from 'rxjs';
import { adminPageQuery, adminRecord, decodeAdminPage, isCount, isDate } from '../../core/http/admin-catalog-read';
import { ApiClientService } from '../../core/http/api-client.service';
import { isApiGuid } from '../../core/http/is-api-guid';

// Permission names are published by the authenticated Admin browser session.
// The server still checks resource-level grants for every GET request.
export const CAMPAIGN_CATALOG_PERMISSION = 'campaigns.read';
export const SPONSOR_CATALOG_PERMISSION = 'sponsors.read';

export const campaignTypes = [
  { value: 1, label: 'Sponsored game' }, { value: 2, label: 'Sponsored place' },
  { value: 3, label: 'Sponsored mission' }, { value: 4, label: 'District pass' },
] as const;
export const campaignStatuses = ['Draft', 'Scheduled', 'Published', 'Paused', 'Archived'] as const;

type CampaignType = typeof campaignTypes[number]['value'];
type CampaignStatus = 0 | 1 | 2 | 3 | 4;

export interface AdminCampaign {
  readonly id: string;
  readonly status: CampaignStatus;
  readonly type: CampaignType;
  readonly sponsorId: string;
  readonly contentId: string;
  readonly targetDistrict: string | null;
  readonly budgetCoins: number;
  readonly startAtUtc: string;
  readonly endAtUtc: string;
}

const route = '/api/admin/campaigns';

function decodeCampaign(value: unknown): AdminCampaign {
  const { id, type, sponsorId, contentId, targetDistrict, budgetCoins, startAtUtc, endAtUtc, status } = adminRecord(value);
  if (!isGuid(id) || !isGuid(sponsorId) || !isGuid(contentId) ||
      (type !== 1 && type !== 2 && type !== 3 && type !== 4) ||
      (status !== 0 && status !== 1 && status !== 2 && status !== 3 && status !== 4) ||
      (targetDistrict !== null && (typeof targetDistrict !== 'string' || !targetDistrict.trim() || targetDistrict.length > 160)) ||
      (type === 4 && targetDistrict === null) || !isCount(budgetCoins) ||
      !isDate(startAtUtc) || !isDate(endAtUtc) || Date.parse(endAtUtc) <= Date.parse(startAtUtc)) {
    throw new TypeError('Invalid campaign record.');
  }
  return { id, type, sponsorId, contentId, targetDistrict, budgetCoins, startAtUtc, endAtUtc, status };
}

function isGuid(value: unknown): value is string {
  return typeof value === 'string' && isApiGuid(value);
}

function decodeSponsors(value: unknown) {
  if (!Array.isArray(value)) throw new TypeError('Invalid campaign sponsors.');
  return value.map(row => {
    const { id, name } = adminRecord(row);
    if (!isGuid(id) || typeof name !== 'string' || !name.trim() || name.length > 160) {
      throw new TypeError('Invalid campaign sponsor.');
    }
    return { id, name };
  });
}

@Injectable({ providedIn: 'root' })
export class AdminCampaignApi {
  private readonly api = inject(ApiClientService);
  readonly permission = CAMPAIGN_CATALOG_PERMISSION;
  readonly sponsorPermission = SPONSOR_CATALOG_PERMISSION;

  list(page: number) {
    return this.get(`${route}?${adminPageQuery(page)}`).pipe(
      map(value => decodeAdminPage(value, page, decodeCampaign)),
    );
  }

  detail(id: string) {
    if (!isGuid(id)) return throwError(() => new TypeError('Invalid campaign ID.'));
    return this.get(`${route}/${id}`).pipe(map(value => {
      const campaign = decodeCampaign(value);
      if (campaign.id.toLowerCase() !== id.toLowerCase()) throw new TypeError('Unexpected campaign ID.');
      return campaign;
    }));
  }

  sponsors() {
    return this.get(`${route}/sponsors`, this.sponsorPermission).pipe(map(decodeSponsors));
  }

  private get(path: `/api/admin/${string}`, permission = this.permission) {
    return this.api.getBrowserAdminRead<unknown>(path, permission);
  }
}
