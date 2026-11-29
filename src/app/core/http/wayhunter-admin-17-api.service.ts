/**
 * WAYHUNTER Angular Admin — 17-module, read-only API facade.
 * Additive adapter for existing verified Backend contracts.
 * It does NOT replace the feature services already wired in the project.
 * HTTP requests use the existing same-origin Admin browser session and scoped grants.
 * ADM-08/ADM-14 deliberately fail closed until authoritative Backend contracts exist.
 */
import { Injectable, inject } from '@angular/core';
import { from, map, Observable, throwError } from 'rxjs';
import { AdminBrowserAuthService, AdminBrowserSession } from '../auth/admin-browser-auth.service';
import { ApiClientService } from './api-client.service';
import { isApiGuid } from './is-api-guid';
import type { AdminDashboardOverview } from '../../features/dashboard/data-access/admin-dashboard-api.service';
import type { AdminUserPage } from '../../features/users/admin-users-api.service';
import type { HunterSubmissionDto } from '../../features/hunter-verification/admin-hunter-api.service';
import type { AdvertisementDto } from '../../features/advertisements/data-access/admin-advertisements-api.service';
import type { PublishedPlace } from '../../features/places/admin-published-places-api.service';
import type { GameAdminQueueItemDto } from '../../features/games/game-creation-queue';
import type { CoinOperationsReport, CoinRuleVersionResponse, CoinReconciliationReport } from '../../features/coins-rewards/data-access/admin-coins-api.service';
import type { RedemptionQueuePage } from '../../features/redemptions-settlements/data-access/admin-redemption-api.service';
import type { NotificationJobReceipt, } from '../../features/notifications/models/notification-actions';
import type { AdminSafetyTarget, AdminSafetySummary } from '../../features/group-trips/models/admin-safety-summary';

type Page<T> = { readonly items: readonly T[]; readonly hasNext: boolean };
export type AdminTripRow = { readonly tripId: string; readonly draftStatus: 0 | 1 };
export type AdminStockRow = {
  readonly offerId: string;
  readonly unassignedUnexpired: number;
  readonly assigned: number;
  readonly unassignedExpired: number;
};

@Injectable({ providedIn: 'root' })
export class WayhunterAdmin17ApiService {
  private readonly http = inject(ApiClientService);
  private readonly auth = inject(AdminBrowserAuthService);

  // ADM-01: use real browser login/session/logout; never use localStorage credentials.
  authentication(): Observable<AdminBrowserSession> {
    return from(this.auth.verify()).pipe(map(valid => {
      const session = this.auth.session();
      if (!valid || !session) throw new Error('Verified Admin session required.');
      return session;
    }));
  }

  // ADM-02: real Dashboard SQL KPIs, no invented totals.
  dashboard(): Observable<AdminDashboardOverview> {
    return this.get('/api/admin/dashboard/overview', 'dashboard.overview.read');
  }

  // ADM-03: server-side user directory filters/pagination.
  users(page = 1, userId = '', status = ''): Observable<AdminUserPage> {
    const q = new URLSearchParams({ page: String(this.validPage(page)) });
    if (userId) q.set('userId', userId);
    if (status) q.set('status', status);
    return this.get(`/api/admin/users?${q}`, 'users.directory.read');
  }

  // ADM-04: Hunter submissions queue.
  hunterVerification(): Observable<readonly HunterSubmissionDto[]> {
    return this.get('/api/admin/hunter/submissions', 'hunter.verification.read');
  }

  // ADM-05: Advertisement read (writes use existing AdminBrowserAuthService methods).
  advertisements(): Observable<readonly AdvertisementDto[]> {
    return this.get('/api/admin/advertisements', 'advertisements.read');
  }

  // ADM-06: approved published Places only.
  places(page = 1, search = '', district = ''): Observable<Page<PublishedPlace>> {
    const q = new URLSearchParams({ page: String(this.validPage(page)), search, district });
    return this.get(`/api/admin/places/published?${q}`, 'places.published.read');
  }

  // ADM-07: authorized trip metadata only; not historical GPS tracks.
  trips(page = 1, tripId = ''): Observable<Page<AdminTripRow>> {
    if (tripId && !isApiGuid(tripId)) return this.invalid('Trip ID must be a GUID.');
    const q = new URLSearchParams({ page: String(this.validPage(page)) });
    if (tripId) q.set('tripId', tripId);
    return this.get(`/api/admin/trips?${q}`, 'trips.directory.read');
  }

  // ADM-08: no approved Admin hazard visibility contract. Do not invent a URL.
  hazards(): Observable<never> {
    return this.invalid('ADM-08 unavailable: Admin hazard report/evidence visibility contract not approved.');
  }

  // ADM-09: requires server-side exact trip/session grant and audit.
  groupTrips(page = 1): Observable<Page<AdminSafetyTarget>> {
    return this.get(`/api/admin/safety/sessions?page=${this.validPage(page)}`, 'group-trips.safety.read');
  }
  groupTripDetail(tripPlanId: string, sessionId: string): Observable<AdminSafetySummary> {
    if (!isApiGuid(tripPlanId) || !isApiGuid(sessionId)) return this.invalid('Trip/session IDs must be GUIDs.');
    return this.get(`/api/admin/safety/trips/${tripPlanId}/sessions/${sessionId}`, 'group-trips.safety.read');
  }

  // ADM-10: actual M5 creation-review queue. Player-proof workflow is separate.
  games(page = 1, pageSize = 20, search = ''): Observable<Page<GameAdminQueueItemDto>> {
    const q = new URLSearchParams({ page: String(this.validPage(page)), pageSize: String(this.validPageSize(pageSize)), search });
    return this.get(`/api/admin/games/reviews/creation-queue?${q}`, 'games.creation-queue.read');
  }

  // ADM-11: server-authoritative Coin rule versions / operations / reconciliation.
  coins(): Observable<CoinOperationsReport> {
    return this.get('/api/admin/coins-wallet/reports/operations', 'coins.reports.read');
  }
  coinRuleVersions(): Observable<readonly CoinRuleVersionResponse[]> {
    return this.get('/api/admin/coins-wallet/rule-versions', 'coins.reports.read');
  }
  coinReconciliation(): Observable<CoinReconciliationReport> {
    return this.get('/api/admin/coins-wallet/reports/reconciliation', 'coins.reports.read');
  }

  // ADM-12: offer-scoped stock ONLY. Merchant ownership directory is not defined.
  inventory(page = 1, offerId = ''): Observable<Page<AdminStockRow>> {
    if (offerId && !isApiGuid(offerId)) return this.invalid('Offer ID must be a GUID.');
    const q = new URLSearchParams({ page: String(this.validPage(page)) });
    if (offerId) q.set('offerId', offerId);
    return this.get(`/api/admin/coins-wallet/vouchers/stock?${q}`, 'vouchers.stock.read');
  }

  // ADM-13: read queue only; approvals/rejections/issues must use protected write methods.
  redemptions(page = 1): Observable<RedemptionQueuePage> {
    return this.get(`/api/admin/coins-wallet/vouchers/requests?page=${this.validPage(page)}&pageSize=20`,
      'redemptions.queue.read');
  }

  // ADM-14: sponsor/content ownership and publication contracts are not approved.
  campaigns(): Observable<never> {
    return this.invalid('ADM-14 unavailable: Campaign sponsor/content ownership contract not approved.');
  }

  // ADM-15: currently only the verified M6 Coins portion of Reports is authoritative.
  reports(): Observable<CoinOperationsReport> {
    return this.get('/api/admin/coins-wallet/reports/operations', 'coins.reports.read');
  }

  // ADM-16: accessible Admin-owned notification schedules (job authorization remains server-side).
  notifications(): Observable<readonly NotificationJobReceipt[]> {
    return this.get('/api/admin/notifications/schedules', 'notifications.summary.read');
  }

  // ADM-17: current Admin's own session expiry; not system-wide audit/configuration.
  settingsSession(): Observable<{ readonly userId: string; readonly expiresAtUtc: string }> {
    return this.authentication().pipe(map(({ userId, expiresAtUtc }) => ({ userId, expiresAtUtc })));
  }

  private get<T>(path: `/api/admin/${string}`, permission: string): Observable<T> {
    return this.http.getBrowserAdminRead<T>(path, permission);
  }

  private invalid(message: string): Observable<never> {
    return throwError(() => new Error(message));
  }

  private validPage(value: number): number {
    if (!Number.isSafeInteger(value) || value < 1 || value > 100_000) {
      throw new RangeError('Page must be a positive integer.');
    }
    return value;
  }

  private validPageSize(value: number): number {
    if (!Number.isSafeInteger(value) || value < 1 || value > 100) {
      throw new RangeError('Page size must be between 1 and 100.');
    }
    return value;
  }
}
