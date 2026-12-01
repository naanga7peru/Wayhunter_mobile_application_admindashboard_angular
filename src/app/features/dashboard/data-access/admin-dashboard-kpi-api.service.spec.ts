import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AdminRedemptionApiService } from '../../redemptions-settlements/data-access/admin-redemption-api.service';
import { AdminGamesQueueApiService } from '../../games/data-access/admin-games-queue-api.service';
import { AdminHunterApiService } from '../../hunter-verification/admin-hunter-api.service';
import { AdminDashboardKpiApiService } from './admin-dashboard-kpi-api.service';

describe('ADM-02 live Dashboard counts (no demo fallback)', () => {
  const hunter = { listPending: vi.fn() };
  const games = { listBrowser: vi.fn() };
  const redemptions = { listPending: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: AdminHunterApiService, useValue: hunter },
        { provide: AdminGamesQueueApiService, useValue: games },
        { provide: AdminRedemptionApiService, useValue: redemptions },
      ],
    });
  });

  it('gets the complete pending Hunter queue from the authorized browser endpoint', async () => {
    hunter.listPending.mockReturnValue(of([{ submissionId: 'a' }, { submissionId: 'b' }]));
    const count = await firstValueFrom(TestBed.inject(AdminDashboardKpiApiService).pendingHunterReviews());
    expect(count).toBe(2);
    expect(hunter.listPending).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('reports a genuine zero and never fabricates a count on failure', async () => {
    hunter.listPending.mockReturnValue(of([]));
    expect(await firstValueFrom(TestBed.inject(AdminDashboardKpiApiService).pendingHunterReviews())).toBe(0);
    hunter.listPending.mockReturnValue(throwError(() => new Error('403')));
    await expect(firstValueFrom(TestBed.inject(AdminDashboardKpiApiService).pendingHunterReviews())).rejects.toThrow();
  });

  it('fetches all game creation review pages instead of using first-page length as the total', async () => {
    games.listBrowser.mockImplementation((page: number) => of(page === 1
      ? { items: Array.from({ length: 100 }, (_, i) => ({ gameId: String(i) })), hasNext: true }
      : { items: [{ gameId: '100' }, { gameId: '101' }], hasNext: false }));
    const count = await firstValueFrom(TestBed.inject(AdminDashboardKpiApiService).pendingGameCreationReviews());
    expect(count).toBe(102);
    expect(games.listBrowser.mock.calls).toEqual([[1, 100, ''], [2, 100, '']]);
  });

  it('rejects a malformed or incomplete Game response', async () => {
    games.listBrowser.mockReturnValue(of({ items: [], hasNext: true }));
    await expect(firstValueFrom(TestBed.inject(AdminDashboardKpiApiService).pendingGameCreationReviews()))
      .rejects.toThrow('Invalid paginated Game queue');
  });

  it.each([0, 27])('reads a scoped voucher queue total of %s from SQL', async totalCount => {
    redemptions.listPending.mockReturnValue(of({ totalCount }));
    const count = await firstValueFrom(TestBed.inject(AdminDashboardKpiApiService).pendingVoucherRequests());
    expect(count).toBe(totalCount);
    expect(redemptions.listPending).toHaveBeenCalledExactlyOnceWith(1, true);
  });

  it('propagates denied voucher requests and rejects malformed totals', async () => {
    const denied = new Error('Access denied');
    const api = TestBed.inject(AdminDashboardKpiApiService);
    redemptions.listPending.mockReturnValue(throwError(() => denied));
    await expect(firstValueFrom(api.pendingVoucherRequests())).rejects.toBe(denied);
    redemptions.listPending.mockReturnValue(of({ totalCount: null }));
    await expect(firstValueFrom(api.pendingVoucherRequests())).rejects.toThrow('Invalid pending redemption count.');
  });
});
