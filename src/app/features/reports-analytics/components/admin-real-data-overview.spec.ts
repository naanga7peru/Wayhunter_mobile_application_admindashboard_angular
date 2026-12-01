import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AdminBrowserAuthService, AdminBrowserSession } from '../../../core/auth/admin-browser-auth.service';
import { ApiClientService } from '../../../core/http/api-client.service';
import { AdminAdvertisementsApiService } from '../../advertisements/data-access/admin-advertisements-api.service';
import { AdminCampaignApi } from '../../campaigns/admin-campaign-api';
import { AdminGamesQueueApiService } from '../../games/data-access/admin-games-queue-api.service';
import { AdminSafetyApiService } from '../../group-trips/data-access/admin-safety-api.service';
import { AdminHazardCatalogApi } from '../../hazards/data-access/admin-hazard-catalog-api';
import { AdminHunterApiService } from '../../hunter-verification/admin-hunter-api.service';
import { AdminMerchantInventoryApi } from '../../merchants-voucher-inventory/data-access/admin-merchant-inventory-api';
import { AdminNotificationsApiService } from '../../notifications/data-access/admin-notifications-api.service';
import { AdminPublishedPlacesApiService } from '../../places/admin-published-places-api.service';
import { AdminRedemptionApiService } from '../../redemptions-settlements/data-access/admin-redemption-api.service';
import { AdminUsersApiService } from '../../users/admin-users-api.service';
import { AdminRealDataOverview } from './admin-real-data-overview';

const userA = '00000000-0000-4000-8000-000000000001';

function makeSession(permissions: string[]): AdminBrowserSession {
  return { userId: userA, expiresAtUtc: new Date(Date.now() + 60000).toISOString(), permissions };
}

describe('ADM-15 live module data snapshots', () => {
  function setup(permissions: string[] = [], userResponse: unknown = { items: [], hasNext: false }) {
    const session = signal<AdminBrowserSession | null>(permissions.length ? makeSession(permissions) : null);
    const users = { list: vi.fn(() => of(userResponse)) };
    const api = { getBrowserAdminRead: vi.fn(() => of({ items: [], hasNext: false })) };
    const hunter = { listPending: vi.fn(() => of([])) };
    const advertisements = { list: vi.fn(() => of([])) };
    const places = { list: vi.fn(() => of({ items: [], hasNext: false })) };
    const safety = { listSessions: vi.fn(() => of({ items: [], hasNext: false })) };
    const games = { listBrowser: vi.fn(() => of({ items: [], hasNext: false })) };
    const redemptions = { listPending: vi.fn(() => of({ totalCount: 0, items: [], page: 1, pageSize: 20 })) };
    const stock = {
      stockPermission: 'vouchers.stock.read',
      stock: vi.fn(() => of({ items: [{}], totalCount: 1, page: 1, pageSize: 20 })),
      merchantPermission: 'merchants.read',
      merchants: vi.fn(() => of({ items: [{}], totalCount: 1, page: 1, pageSize: 20 })),
    };
    const hazards = { permission: 'hazards.read', list: vi.fn(() => of({ items: [{}] })) };
    const campaigns = {
      permission: 'campaigns.read',
      sponsorPermission: 'sponsors.read',
      list: vi.fn(() => of({ items: [{}] })),
      sponsors: vi.fn(() => of([{}])),
    };
    const notifications = { listHistory: vi.fn(() => of([])) };
    TestBed.configureTestingModule({ providers: [
      { provide: AdminBrowserAuthService, useValue: { session } },
      { provide: ApiClientService, useValue: api },
      { provide: AdminUsersApiService, useValue: users },
      { provide: AdminHunterApiService, useValue: hunter },
      { provide: AdminAdvertisementsApiService, useValue: advertisements },
      { provide: AdminPublishedPlacesApiService, useValue: places },
      { provide: AdminHazardCatalogApi, useValue: hazards },
      { provide: AdminCampaignApi, useValue: campaigns },
      { provide: AdminSafetyApiService, useValue: safety },
      { provide: AdminGamesQueueApiService, useValue: games },
      { provide: AdminRedemptionApiService, useValue: redemptions },
      { provide: AdminMerchantInventoryApi, useValue: stock },
      { provide: AdminNotificationsApiService, useValue: notifications },
    ] });
    const fixture = TestBed.createComponent(AdminRealDataOverview);
    const page = fixture.nativeElement as HTMLElement;
    const metricRows = () => Array.from(page.querySelectorAll('.wh-live-table tbody tr'));
    const metricValue = (label: string) => metricRows().find(row =>
      row.querySelector('th[scope="row"]')?.textContent?.includes(label),
    )?.querySelector('td[data-kind]')?.textContent?.trim();
    async function settle() { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); }
    return { fixture, page, metricRows, metricValue, settle, session, users, api, hunter, advertisements, places, safety, games, redemptions, notifications, stock, hazards, campaigns };
  }

  it('makes no protected requests for a signed-out session and does not show synthetic metrics', async () => {
    const h = setup();
    await h.settle();
    expect(h.metricRows()).toHaveLength(14);
    expect(h.page.textContent).toContain('Access denied');
    expect(h.page.textContent).not.toContain('Demo data');
    expect(h.users.list).not.toHaveBeenCalled();
    expect(h.api.getBrowserAdminRead).not.toHaveBeenCalled();
    expect(h.games.listBrowser).not.toHaveBeenCalled();
  });

  it('uses only explicitly granted APIs and clears a value as soon as the session is revoked', async () => {
    const h = setup(['users.directory.read'], { items: [{ userId: userA }, { userId: userA }], hasNext: false });
    await h.settle();
    expect(h.users.list).toHaveBeenCalledExactlyOnceWith({ page: 1, userId: '', status: '' });
    expect(h.metricValue('ADM-03 | Users')).toBe('2');
    expect(h.api.getBrowserAdminRead).not.toHaveBeenCalled();
    expect(h.hunter.listPending).not.toHaveBeenCalled();
    h.session.set(null);
    await h.settle();
    expect(h.metricValue('ADM-03 | Users')).toBe('Access denied');
  });

  it('uses the scoped stock adapter and displays the returned page count', async () => {
    const h = setup(['vouchers.stock.read']);
    await h.settle();
    expect(h.stock.stock).toHaveBeenCalledExactlyOnceWith(1, '');
    expect(h.metricValue('ADM-12 | Voucher offers')).toBe('1');
  });

  it('reads hazards, merchants and campaigns using separate grants', async () => {
    const h = setup(['hazards.read', 'merchants.read', 'campaigns.read']);
    await h.settle();
    expect(h.hazards.list).toHaveBeenCalledExactlyOnceWith(1, '');
    expect(h.stock.merchants).toHaveBeenCalledExactlyOnceWith(1);
    expect(h.campaigns.list).toHaveBeenCalledExactlyOnceWith(1);
    expect(h.campaigns.sponsors).not.toHaveBeenCalled();
    expect(h.stock.stock).not.toHaveBeenCalled();
  });

  it('never converts a malformed Backend page to a fake zero', async () => {
    const h = setup(['users.directory.read'], { items: null, hasNext: false });
    await h.settle();
    expect(h.metricValue('ADM-03 | Users')).toBe('Read failed');
  });
});
