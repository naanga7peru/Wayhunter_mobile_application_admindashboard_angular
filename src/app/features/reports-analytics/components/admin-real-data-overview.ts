import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { UiCard } from '../../../shared/ui/card';
import { defer, map, Observable, Subject } from 'rxjs';
import { ApiClientService } from '../../../core/http/api-client.service';
import { scopedAdminRead } from '../../../core/http/admin-read-state';
import { AdminAdvertisementsApiService } from '../../advertisements/data-access/admin-advertisements-api.service';
import { AdminGamesQueueApiService } from '../../games/data-access/admin-games-queue-api.service';
import { AdminSafetyApiService } from '../../group-trips/data-access/admin-safety-api.service';
import { AdminHunterApiService } from '../../hunter-verification/admin-hunter-api.service';
import { AdminMerchantInventoryApi } from '../../merchants-voucher-inventory/data-access/admin-merchant-inventory-api';
import { AdminNotificationsApiService } from '../../notifications/data-access/admin-notifications-api.service';
import { AdminPublishedPlacesApiService } from '../../places/admin-published-places-api.service';
import { AdminRedemptionApiService } from '../../redemptions-settlements/data-access/admin-redemption-api.service';
import { AdminUsersApiService } from '../../users/admin-users-api.service';

/**
 * Live, authorized, scoped read snapshots. These are NOT a cross-module total or
 * a substitute for each module's own workflow. Page-one metrics are labeled as such.
 * No fallback to fixture or demo data, and no reads are issued without the
 * corresponding permission. Losing a grant immediately clears the display.
 */
@Component({
  standalone: true,
  selector: 'wayhunter-admin-real-data-overview',
  imports: [UiCard],
  styleUrl: './admin-real-data-overview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <wh-card heading="Live authorized module data">
      <section aria-label="Verified SQL-backed module sources">
        <p class="description">Read-only values from the currently configured Backend database.
          Page-one counts are not full totals; each API applies its own resource grants.
          No fake records are used.</p>
        <button class="refresh" type="button" (click)="refresh.next()">Refresh live sources</button>
        <dl class="metric-list">
          @for (metric of metrics; track metric.key) {
            <div class="metric">
              <dt>{{ metric.label }}</dt>
              <dd aria-live="polite">
                @if (metric.state(); as state) {
                  @switch (state.kind) {
                    @case ('ready') { <span>{{ state.data }}</span> }
                    @case ('loading') { <span>Loading…</span> }
                    @case ('denied') { <span>Access denied</span> }
                    @case ('unavailable') { <span>Unavailable</span> }
                    @case ('error') { <span>Read failed</span> }
                  }
                }
              </dd>
            </div>
          }
        </dl>
        <p class="description">ADM-01 Auth, ADM-02 Dashboard, ADM-11 Coins, ADM-15 Reports and ADM-17 own-session
          each retain their existing live screens. ADM-08 Hazards and ADM-14 Campaigns have no approved Admin read contracts.
          Security audit feeds and cross-module time-series remain unavailable.</p>
      </section>
    </wh-card>
  `,
})
export class AdminRealDataOverview {
  private readonly api = inject(ApiClientService);
  private readonly users = inject(AdminUsersApiService);
  private readonly hunter = inject(AdminHunterApiService);
  private readonly advertisements = inject(AdminAdvertisementsApiService);
  private readonly places = inject(AdminPublishedPlacesApiService);
  private readonly safety = inject(AdminSafetyApiService);
  private readonly games = inject(AdminGamesQueueApiService);
  private readonly redemptions = inject(AdminRedemptionApiService);
  private readonly inventory = inject(AdminMerchantInventoryApi);
  private readonly notifications = inject(AdminNotificationsApiService);
  protected readonly refresh = new Subject<void>();

  private countRows(rows: unknown): number {
    if (!Array.isArray(rows)) throw new TypeError('Expected an authorized array response.');
    return rows.length;
  }

  private pageOneCount(result: unknown): number {
    if (!result || typeof result !== 'object' || !('items' in result) || !('hasNext' in result) ||
        !Array.isArray(result.items) || typeof result.hasNext !== 'boolean') {
      throw new TypeError('Invalid authorized page response.');
    }
    return result.items.length;
  }

  private metric(key: string, label: string, permission: string, read: () => Observable<number>) {
    return {
      key, label,
      state: toSignal(scopedAdminRead(permission, defer(read), this.refresh), { requireSync: true }),
    };
  }

  protected readonly metrics = [
    this.metric('users', 'ADM-03 Users visible (page 1)', 'users.directory.read',
      () => this.users.list({ page: 1, userId: '', status: '' }).pipe(map(page => this.pageOneCount(page)))),
    this.metric('hunter', 'ADM-04 Pending Hunter submissions', 'hunter.verification.read',
      () => this.hunter.listPending(true).pipe(map(rows => this.countRows(rows)))),
    this.metric('ads', 'ADM-05 Advertisement inventory rows', 'advertisements.read',
      () => this.advertisements.list(true).pipe(map(rows => this.countRows(rows)))),
    this.metric('places', 'ADM-06 Published places visible (page 1)', 'places.published.read',
      () => this.places.list(1, '', '').pipe(map(page => this.pageOneCount(page)))),
    this.metric('trips', 'ADM-07 Trips visible (page 1)', 'trips.directory.read',
      () => this.api.getBrowserAdminRead<{ items: readonly unknown[]; hasNext: boolean }>(
        '/api/admin/trips?page=1', 'trips.directory.read').pipe(map(page => this.pageOneCount(page)))),
    this.metric('sessions', 'ADM-09 Group sessions visible (page 1)', 'group-trips.safety.read',
      () => this.safety.listSessions(1).pipe(map(page => this.pageOneCount(page)))),
    this.metric('games', 'ADM-10 Game creation reviews visible (page 1)', 'games.creation-queue.read',
      () => this.games.listBrowser(1, 20, '').pipe(map(page => this.pageOneCount(page)))),
    this.metric('stock', 'ADM-12 Voucher offers visible (page 1)', this.inventory.stockPermission,
      () => this.inventory.stock(1, '').pipe(map(page => page.items.length))),
    this.metric('redemptions', 'ADM-13 Pending redemption requests (Backend total)', 'redemptions.queue.read',
      () => this.redemptions.listPending(1, true).pipe(map(page => {
        if (!Number.isSafeInteger(page?.totalCount) || page.totalCount < 0) {
          throw new TypeError('Invalid redemption total.');
        }
        return page.totalCount;
      }))),
    this.metric('notifications', 'ADM-16 Notification jobs visible', 'notifications.summary.read',
      () => this.notifications.listHistory().pipe(map(rows => this.countRows(rows)))),
  ];
}
