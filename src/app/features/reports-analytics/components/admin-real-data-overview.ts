import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { UiCard } from '../../../shared/ui/card';
import { defer, map, Observable, Subject } from 'rxjs';
import { ApiClientService } from '../../../core/http/api-client.service';
import { scopedAdminRead } from '../../../core/http/admin-read-state';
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
<!-- WAYHUNTER-LIVE-REPORT-V3: Uses real, authorized API reads only. -->
    <wh-card>
    <section class="wh-live-report" aria-label="Live reports from authorized modules">
      <div class="wh-live-head">
        <div>
          <p class="wh-live-kicker">LIVE BACKEND SNAPSHOT</p>
          <h2 class="wh-live-title">Module reporting overview</h2>
          <p class="wh-live-description">Current counts returned by permitted Admin APIs. Some figures show page 1 only; they are not system-wide totals or historical trends.</p>
        </div>
        <div class="wh-live-actions">
          <button type="button" class="wh-live-button" (click)="exportStatus.set(''); refresh.next()">Refresh live data</button>
          <button type="button" class="wh-live-button wh-live-button-primary" [disabled]="readyRows().length === 0" (click)="exportCurrentCsv()">Export authorized CSV</button>
        </div>
      </div>
      <p class="wh-live-feedback" role="status" aria-live="polite">{{ exportStatus() }}</p>

      <div class="wh-live-summary" role="group" aria-label="Report data availability">
        <div class="wh-live-summary-card">
          <span>Connected sources</span>
          <strong>{{ reportSummary().ready }} / {{ reportSummary().sources }}</strong>
          <small>Authorized API responses</small>
        </div>
        <div class="wh-live-summary-card">
          <span>Access restricted</span>
          <strong>{{ reportSummary().denied }}</strong>
          <small>Permission / scoped grants</small>
        </div>
        <div class="wh-live-summary-card">
          <span>Unavailable or failed</span>
          <strong>{{ reportSummary().other }}</strong>
          <small>Endpoint or response issue</small>
        </div>
        <div class="wh-live-summary-card">
          <span>Loading</span>
          <strong>{{ reportSummary().loading }}</strong>
          <small>Current API requests</small>
        </div>
      </div>

      <div class="wh-live-filterbar" role="group" aria-label="Live reporting filters">
        <label for="wh-live-group">Module group
          <select #groupSelect id="wh-live-group" [value]="selectedGroup()" (change)="selectedGroup.set(groupSelect.value)">
            <option value="all">All modules</option>
            <option value="Community">Community &amp; safety</option>
            <option value="Travel">Travel &amp; places</option>
            <option value="Outreach">Growth &amp; outreach</option>
            <option value="Rewards">Rewards &amp; inventory</option>
          </select>
        </label>
        <label for="wh-live-status">Data status
          <select #statusSelect id="wh-live-status" [value]="selectedStatus()" (change)="selectedStatus.set(statusSelect.value)">
            <option value="all">All statuses</option>
            <option value="ready">Available</option>
            <option value="loading">Loading</option>
            <option value="denied">Access denied</option>
            <option value="unavailable">Unavailable</option>
            <option value="error">Read failed</option>
          </select>
        </label>
        <p class="wh-live-filter-count">{{ filteredRows().length }} matching module metrics</p>
      </div>

      <div class="wh-live-content">
        <section class="wh-live-chart-panel" aria-labelledby="wh-live-chart-heading">
          <h3 id="wh-live-chart-heading">Live module counts</h3>
          <p class="wh-live-footnote">Individual authorized snapshots. Bar lengths share a visual scale, but page-one counts and endpoint totals have different scopes.</p>
          @if (readyRows().length) {
            <div class="wh-live-bars">
              @for (row of readyRows(); track row.key) {
                <div class="wh-live-bar-row">
                  <div class="wh-live-bar-label"><span>{{ row.label }}</span><strong>{{ row.state.kind === 'ready' ? row.state.data : '' }}</strong></div>
                  <div class="wh-live-track" aria-hidden="true">
                    <div class="wh-live-fill" [style.width.%]="row.state.kind === 'ready' ? (row.state.data / maxCount()) * 100 : 0"></div>
                  </div>
                </div>
              }
            </div>
          } @else {
            <p class="wh-live-empty" role="status">No authorized numeric metrics in these filters. Check access or change the filters.</p>
          }
        </section>
        <section class="wh-live-table-panel" aria-labelledby="wh-live-table-heading">
          <h3 id="wh-live-table-heading">Source-by-source report</h3>
          <div class="wh-live-table-scroll" role="region" aria-label="Live reporting table" tabindex="0">
            <table class="wh-live-table">
              <thead><tr><th scope="col">Module</th><th scope="col">Metric / scope</th><th scope="col">Value or status</th></tr></thead>
              <tbody>
                @for (row of filteredRows(); track row.key) {
                  <tr>
                    <td>{{ row.group }}</td>
                    <th scope="row">{{ row.label }}<small>{{ scopeLabel(row.key) }}</small></th>
                    <td [attr.data-kind]="row.state.kind" aria-live="polite">
                      @switch (row.state.kind) {
                        @case ('ready') { {{ row.state.data }} }
                        @case ('loading') { Loading... }
                        @case ('denied') { Access denied }
                        @case ('unavailable') { Unavailable }
                        @case ('error') { Read failed }
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="3">No module metrics match these filters.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <p class="wh-live-footnote wh-live-policy">Only approved, read-only module endpoints are used. Restricted sources are not replaced by invented zeros. Cross-module historical trends, impressions/clicks and unapproved aggregate reports require dedicated Backend contracts.</p>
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
  private readonly hazards = inject(AdminHazardCatalogApi);
  private readonly campaigns = inject(AdminCampaignApi);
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
    this.metric('users', 'ADM-03 | Users (Page 1)', 'users.directory.read',
      () => this.users.list({ page: 1, userId: '', status: '' }).pipe(map(page => this.pageOneCount(page)))),
    this.metric('hunter', 'ADM-04 | Pending Hunter reviews', 'hunter.verification.read',
      () => this.hunter.listPending(true).pipe(map(rows => this.countRows(rows)))),
    this.metric('ads', 'ADM-05 | Advertisements', 'advertisements.read',
      () => this.advertisements.list(true).pipe(map(rows => this.countRows(rows)))),
    this.metric('places', 'ADM-06 | Published places (Page 1)', 'places.published.read',
      () => this.places.list(1, '', '').pipe(map(page => this.pageOneCount(page)))),
    this.metric('trips', 'ADM-07 | Trips (Page 1)', 'trips.directory.read',
      () => this.api.getBrowserAdminRead<{ items: readonly unknown[]; hasNext: boolean }>(
        '/api/admin/trips?page=1', 'trips.directory.read').pipe(map(page => this.pageOneCount(page)))),
    this.metric('hazards', 'ADM-08 | Hazard reports (Page 1)', this.hazards.permission,
      () => this.hazards.list(1, '').pipe(map(page => page.items.length))),
    this.metric('sessions', 'ADM-09 | Group sessions (Page 1)', 'group-trips.safety.read',
      () => this.safety.listSessions(1).pipe(map(page => this.pageOneCount(page)))),
    this.metric('games', 'ADM-10 | Game reviews (Page 1)', 'games.creation-queue.read',
      () => this.games.listBrowser(1, 20, '').pipe(map(page => this.pageOneCount(page)))),
    this.metric('stock', 'ADM-12 | Voucher offers (Page 1)', this.inventory.stockPermission,
      () => this.inventory.stock(1, '').pipe(map(page => page.items.length))),
    this.metric('merchants', 'ADM-12 | Merchants (Page 1)', this.inventory.merchantPermission,
      () => this.inventory.merchants(1).pipe(map(page => page.items.length))),
    this.metric('redemptions', 'ADM-13 | Pending redemptions (Backend total)', 'redemptions.queue.read',
      () => this.redemptions.listPending(1, true).pipe(map(page => {
        if (!Number.isSafeInteger(page?.totalCount) || page.totalCount < 0) {
          throw new TypeError('Invalid redemption total.');
        }
        return page.totalCount;
      }))),
    this.metric('campaigns', 'ADM-14 | Campaigns (Page 1)', this.campaigns.permission,
      () => this.campaigns.list(1).pipe(map(page => page.items.length))),
    this.metric('sponsors', 'ADM-14 | Sponsors', this.campaigns.sponsorPermission,
      () => this.campaigns.sponsors().pipe(map(rows => this.countRows(rows)))),
    this.metric('notifications', 'ADM-16 | Notification jobs', 'notifications.summary.read',
      () => this.notifications.listHistory().pipe(map(rows => this.countRows(rows)))),
  ];
// Presentation only: retain the existing scoped API reads and their permission gates.
  protected readonly selectedGroup = signal('all');
  protected readonly selectedStatus = signal('all');
  protected readonly exportStatus = signal('');

  private readonly moduleGroups: Readonly<Record<string, string>> = {
    users: 'Community', hunter: 'Community', games: 'Community',
    places: 'Travel', trips: 'Travel', sessions: 'Travel',
    ads: 'Outreach', notifications: 'Outreach', campaigns: 'Outreach', sponsors: 'Outreach',
    stock: 'Rewards', redemptions: 'Rewards', merchants: 'Rewards',
  };

  protected readonly rows = computed(() => this.metrics.map(metric => ({
    key: metric.key,
    label: metric.label,
    group: this.moduleGroups[metric.key] ?? 'Other',
    state: metric.state(),
  })));

  protected readonly filteredRows = computed(() => this.rows().filter(row =>
    (this.selectedGroup() === 'all' || row.group === this.selectedGroup()) &&
    (this.selectedStatus() === 'all' || row.state.kind === this.selectedStatus()),
  ));

  protected readonly readyRows = computed(() => this.filteredRows().filter(row => row.state.kind === 'ready'));
  protected readonly maxCount = computed(() => Math.max(1, ...this.readyRows().map(row =>
    row.state.kind === 'ready' ? row.state.data : 0)));

  protected readonly reportSummary = computed(() => {
    const rows = this.rows();
    return {
      sources: rows.length,
      ready: rows.filter(row => row.state.kind === 'ready').length,
      denied: rows.filter(row => row.state.kind === 'denied').length,
      other: rows.filter(row => row.state.kind === 'error' || row.state.kind === 'unavailable').length,
      loading: rows.filter(row => row.state.kind === 'loading').length,
    };
  });

  protected scopeLabel(key: string): string {
    if (['users', 'places', 'trips', 'sessions', 'games', 'stock', 'merchants'].includes(key)) {
      return 'Page one of granted results; not an overall total';
    }
    if (key === 'redemptions') return 'Backend total within granted scope';
    return 'Current authorized endpoint response; may be bounded';
  }

  protected exportCurrentCsv(): void {
    // Export only currently visible, authorized values. A denied or revoked grant cannot become a stale CSV row.
    const current = this.readyRows();
    if (!current.length) {
      this.exportStatus.set('No authorized values are available to export.');
      return;
    }
    const encode = (text: string) => {
      const safe = /^[=+@\-\t\r]/.test(text) ? "'" + text : text;
      return '"' + safe.replace(/"/g, '""') + '"';
    };
    const exportedAt = new Date().toISOString();
    const csv = [
      ['Module', 'Metric', 'Value', 'Scope', 'ExportedAtUtc'].map(encode).join(','),
      ...current.map(row => [
        row.group, row.label, row.state.kind === 'ready' ? String(row.state.data) : '',
        this.scopeLabel(row.key), exportedAt,
      ].map(encode).join(',')),
    ].join('\r\n');
    let url: string | null = null;
    let link: HTMLAnchorElement | null = null;
    try {
      url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
      link = document.createElement('a');
      link.href = url;
      link.download = 'wayhunter-live-authorized-reports.csv';
      document.body.appendChild(link);
      link.click();
      this.exportStatus.set('Authorized CSV export started.');
    } catch {
      this.exportStatus.set('CSV export could not be started.');
    } finally {
      link?.remove();
      if (url) {
        const objectUrl = url;
        // Allow the browser to read the blob before releasing its reference.
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      }
    }
  }
}
