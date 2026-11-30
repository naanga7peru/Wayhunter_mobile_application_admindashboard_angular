import { NgTemplateOutlet, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, defaultIfEmpty, defer, distinctUntilChanged, map, Observable, of, startWith, Subject, switchMap, take, timeout } from 'rxjs';
import { AdminBrowserAuthService } from '../../core/auth/admin-browser-auth.service';
import { AdminDashboardApiService, AdminDashboardOverview, DASHBOARD_OVERVIEW_PERMISSION } from './data-access/admin-dashboard-api.service';
import { ApiClientService } from '../../core/http/api-client.service';
import { adminCatalogMessages, adminCatalogRead, adminRecord, isCount, isDate } from '../../core/http/admin-catalog-read';
import { AdminDashboardKpiApiService } from './data-access/admin-dashboard-kpi-api.service';
import { UiButton } from '../../shared/ui/button';
import { UiCard } from '../../shared/ui/card';
import { TableColumn, UiDataTable } from '../../shared/ui/data-table';
import { FilterOption, UiFilterSelect } from '../../shared/ui/filter-select';
import { StatusTone, UiStatusBadge } from '../../shared/ui/status-badge';
import { DashboardChart } from './components/dashboard-chart';
import { decodeDistrictActivity } from './data-access/admin-district-activity';
import { UiEmptyState, UiErrorState, UiLoadingState } from '../../shared/ui/states';
import { DASHBOARD_DEMO_SOURCE, dashboardFixtureCoverage } from './data-access/dashboard-demo';
import { ActivityStatus, DashboardActivity, DashboardRange, DashboardSnapshot, DashboardState } from './models/dashboard-view';

interface LiveCountState {
  readonly scope: string;
  readonly value?: number;
  readonly loading: boolean;
}

function decodeDailyCounts(response: unknown, days: number) {
  const points = adminRecord(response)['points'];
  if (!Array.isArray(points) || points.length !== days) throw new TypeError('Invalid daily series.');
  let previous = Number.NaN;
  return points.map((item, index) => {
    const { dateUtc, count } = adminRecord(item);
    if (typeof dateUtc !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateUtc) ||
        !isDate(dateUtc) || new Date(dateUtc).toISOString().slice(0, 10) !== dateUtc || !isCount(count) ||
        (index > 0 && Date.parse(dateUtc) - previous !== 86_400_000)) {
      throw new TypeError('Invalid daily bucket.');
    }
    previous = Date.parse(dateUtc);
    return { label: dateUtc, value: count };
  });
}

const activityTones: Record<ActivityStatus, StatusTone> = {
  'Completed': 'success',
  'Pending review': 'warning',
  'Scheduled': 'info',
};

@Component({
  standalone: true,
  selector: 'wayhunter-dashboard-page',
  imports: [NgTemplateOutlet, DatePipe, DecimalPipe, RouterLink, UiButton, UiCard, UiDataTable, UiEmptyState, UiErrorState,
    UiFilterSelect, UiLoadingState, UiStatusBadge, DashboardChart],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard-metrics.scss', './dashboard.page.scss'],
})
export class DashboardPage {
  protected readonly authenticatedWorkspace = inject(ActivatedRoute, { optional: true })?.parent?.routeConfig?.path === 'admin';
  private readonly browserAuth = this.authenticatedWorkspace ? inject(AdminBrowserAuthService) : null;
  private readonly dashboardApi = this.authenticatedWorkspace ? inject(AdminDashboardApiService) : null;
  private readonly kpiApi = this.authenticatedWorkspace ? inject(AdminDashboardKpiApiService) : null;
  private readonly permittedUser = computed(() => {
    const session = this.browserAuth?.session();
    return session?.permissions.includes(DASHBOARD_OVERVIEW_PERMISSION) ? session.userId : null;
  });
  private readonly overviewState = toSignal(toObservable(this.permittedUser).pipe(
    distinctUntilChanged(),
    switchMap(userId => userId && this.dashboardApi
      ? this.dashboardApi.readOverview().pipe(
          map(overview => ({ userId, overview })),
          startWith({ userId, overview: undefined }),
          catchError(() => of({ userId, overview: null })),
        )
      : of(null)),
  ), { initialValue: null });
  protected readonly liveOverview = computed(() => {
    const state = this.overviewState();
    return state && state.userId === this.permittedUser() ? state.overview : null;
  });
  // Each source is separately authorized. A missing grant, 403, 503 or malformed
  // response is Unavailable, NEVER a fabricated zero or stale prior-Admin value.
  private readonly hunterReviews = this.liveCount(
    'hunter.verification.read', () => this.kpiApi!.pendingHunterReviews());
  private readonly gameReviews = this.liveCount(
    'games.creation-queue.read', () => this.kpiApi!.pendingGameCreationReviews());
  private readonly voucherRequests = this.liveCount(
    'coins.reports.read', () => this.kpiApi!.pendingVoucherRequests());

  private liveCount(permission: string, fetch: () => Observable<number>) {
    const scope = computed(() => {
      const session = this.browserAuth?.session();
      return session?.permissions.includes(permission)
        ? `${session.userId}:${session.expiresAtUtc}` : null;
    });
    return toSignal(toObservable(scope).pipe(
      distinctUntilChanged(),
      switchMap(current => {
        if (!current) return of<LiveCountState | null>(null);
        const loading: LiveCountState = { scope: current, loading: true };
        return fetch().pipe(
          map((value): LiveCountState => {
            if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid KPI count.');
            return { scope: current, value, loading: false };
          }),
          startWith(loading),
          catchError(() => of<LiveCountState>({ scope: current, loading: false })),
        );
      }),
    ), { initialValue: null });
  }

  private currentCount(state: LiveCountState | null, permission: string) {
    const session = this.browserAuth?.session();
    if (!session?.permissions.includes(permission) ||
        state?.scope !== `${session.userId}:${session.expiresAtUtc}`) {
      return { value: undefined, loading: false };
    }
    return { value: state.value, loading: state.loading };
  }

  protected readonly liveMetrics = computed(() => {
    const overview: AdminDashboardOverview | null | undefined = this.liveOverview();
    return [
      { label: 'Active verified accounts', value: overview?.activeVerifiedAccounts, loading: overview === undefined },
      { label: 'Trip plans today (UTC)', value: overview?.activeTrips, loading: overview === undefined },
      { label: 'Pending Hunter reviews', ...this.currentCount(this.hunterReviews(), 'hunter.verification.read') },
      { label: 'Pending game creation reviews', ...this.currentCount(this.gameReviews(), 'games.creation-queue.read') },
      { label: 'Pending voucher requests', ...this.currentCount(this.voucherRequests(), 'coins.reports.read') },
    ];
  });
  private readonly api = inject(ApiClientService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly range = signal<DashboardRange>('7');
  protected readonly analyticsMessages = {
    ...adminCatalogMessages,
    unavailable: 'This reporting service is unavailable.',
  };
  protected readonly plannedWindow = signal('upcoming-30');
  private readonly districtRevision = signal(0);
  protected readonly liveDistrictActivity = this.authenticatedWorkspace
    ? adminCatalogRead('trips.directory.read', () => {
        this.districtRevision();
        return () => this.api.getBrowserAdminRead<unknown>(
          '/api/admin/dashboard/trip-activity-by-district', 'trips.directory.read',
        ).pipe(map(decodeDistrictActivity));
      })
    : null;
  protected retryDistrictActivity(): void {
    this.districtRevision.update(revision => revision + 1);
  }
  private readonly plannedRevision = signal(0);
  protected readonly plannedWindows: readonly FilterOption[] = [
    { value: 'upcoming-7', label: 'Next 7 days, including today' },
    { value: 'upcoming-30', label: 'Next 30 days, including today' },
    { value: 'upcoming-90', label: 'Next 90 days, including today' },
    { value: 'previous-7', label: 'Previous 7 full days' },
    { value: 'previous-30', label: 'Previous 30 full days' },
    { value: 'previous-90', label: 'Previous 90 full days' },
  ];
  protected readonly plannedTrips = this.authenticatedWorkspace
    ? adminCatalogRead('trips.directory.read', () => {
        this.plannedRevision();
        const [window, days] = this.plannedWindow().split('-');
        return () => this.api.getBrowserAdminRead<unknown>(
          `/api/admin/dashboard/planned-trips?days=${days}&window=${window}`, 'trips.directory.read',
        ).pipe(map(response => decodeDailyCounts(response, Number(days))));
      })
    : null;
  protected readonly hasPlannedTrips = computed(() => {
    const state = this.plannedTrips?.();
    return state?.kind === 'ready' && state.data.some(point => point.value > 0);
  });
  protected selectPlannedWindow(value: string): void {
    if (this.plannedWindows.some(option => option.value === value)) this.plannedWindow.set(value);
  }
  protected retryPlannedTrips(): void {
    this.plannedRevision.update(revision => revision + 1);
  }
  protected readonly registrations = this.authenticatedWorkspace
    ? adminCatalogRead('users.directory.read', () => {
        const range = this.range();
        return () => this.api.getBrowserAdminRead<unknown>(
          `/api/admin/dashboard/registrations?days=${range}`, 'users.directory.read',
        ).pipe(map(response => decodeDailyCounts(response, Number(range))));
      })
    : null;
  protected readonly ownAudit = this.authenticatedWorkspace
    ? adminCatalogRead('settings.audit.own.read', () => () =>
        this.api.getBrowserAdminRead<unknown>('/api/admin/settings/audit/own', 'settings.audit.own.read')
          .pipe(map(response => {
            if (!Array.isArray(response) || response.length > 50) throw new TypeError('Invalid own audit.');
            return response.map(item => {
              const { action, occurredAtUtc } = adminRecord(item);
              if (action !== 'Voucher stock read' || !isDate(occurredAtUtc)) {
                throw new TypeError('Invalid own audit entry.');
              }
              return { action, occurredAtUtc, module: 'Voucher inventory' };
            });
          })))
    : null;
  protected readonly hasRegistrations = computed(() => {
    const state = this.registrations?.();
    return state?.kind === 'ready' && state.data.some(point => point.value > 0);
  });
  private readonly source = inject(DASHBOARD_DEMO_SOURCE);
  private readonly loads = new Subject<DashboardRange>();
  protected readonly fixtureCoverage = dashboardFixtureCoverage;
  protected readonly state = signal<DashboardState>({ kind: 'loading' });
  protected readonly snapshot = computed(() => {
    const state = this.state();
    return (state.kind === 'ready' || state.kind === 'error') && state.snapshot?.range === this.range()
      ? state.snapshot : undefined;
  });
  protected readonly lastLoadedAt = computed(() => {
    const state = this.state();
    return state.kind === 'empty' ? state.loadedAt : this.snapshot()?.loadedAt;
  });
  protected readonly district = signal('');
  private readonly districtActivity = computed(() => this.snapshot()?.view.districtActivity ?? []);
  protected readonly districts = computed<readonly FilterOption[]>(() => [
    { value: '', label: 'All districts' },
    ...this.districtActivity().map(({ district }) => ({ value: district, label: district })),
  ]);
  protected readonly visibleDistrictActivity = computed(() =>
    this.districtActivity().filter(row => !this.district() || row.district === this.district()),
  );
  protected readonly districtScale = computed(() =>
    Math.max(1, ...this.districtActivity().map(row => row.trips)),
  );
  protected readonly backendStatus = signal('Not checked');
  protected readonly checkingBackend = computed(() => this.backendStatus() === 'Checking backend');

  protected readonly ranges: readonly FilterOption[] = [
    { value: '7', label: 'Last 7 days' },
    { value: '30', label: 'Last 30 days' },
    { value: '90', label: 'Last 90 days' },
  ];
  protected readonly activityKey = (activity: DashboardActivity) => activity.id;
  protected readonly activityColumns: readonly TableColumn<DashboardActivity>[] = [
    { id: 'time', heading: 'Date and time (UTC)', cell: event => event.dateTime },
    { id: 'module', heading: 'Module', cell: event => event.module },
    { id: 'activity', heading: 'Activity', cell: event => event.activity },
    { id: 'status', heading: 'Status', cell: event => event.status },
  ];
  protected readonly activitySummary = computed(() => {
    const counts = new Map<ActivityStatus, number>();
    for (const { status } of this.snapshot()?.view.activities ?? []) {
      counts.set(status, (counts.get(status) ?? 0) + 1);
    }
    return Array.from(counts, ([status, count]) => ({
      status, label: status + ' · ' + count, tone: activityTones[status],
    }));
  });

  constructor() {
    this.loads.pipe(
      switchMap(range => {
        const previous = this.state();
        const snapshot = 'snapshot' in previous && previous.snapshot?.range === range
          ? previous.snapshot : undefined;
        this.state.set({ kind: 'loading', snapshot });
        return defer(() => this.source(range)).pipe(
          take(1),
          defaultIfEmpty({ kind: 'unavailable' } as const),
          map((result): DashboardState => result.kind === 'ready'
            ? { kind: 'ready', snapshot: { range, view: result.view, loadedAt: Date.now() } }
            : result.kind === 'empty' ? { kind: 'empty', loadedAt: Date.now() } : { kind: 'unavailable' }),
          catchError(() => of<DashboardState>({ kind: 'error', snapshot })),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(state => {
      const selected = this.district();
      if (state.kind === 'ready' && selected &&
          !state.snapshot.view.districtActivity.some(row => row.district === selected)) {
        this.district.set('');
      }
      this.state.set(state);
    });
    if (!this.authenticatedWorkspace) this.loadSamples();
  }

  protected selectRange(value: string): void {
    if (value === this.range()) return;
    if (value === '7' || value === '30' || value === '90') {
      this.range.set(value);
      this.loadSamples();
    }
  }

  protected loadSamples(): void {
    if (this.authenticatedWorkspace) return;
    this.loads.next(this.range());
  }

  protected checkBackend(): void {
    if (this.checkingBackend()) return;
    this.backendStatus.set('Checking backend');
    this.api.getHealth(this.authenticatedWorkspace).pipe(
      timeout({ first: 5000 }),
      map(health => health?.service === 'Wayhunter.Api' && health.status === 'ok'
        ? 'Backend connected' : 'Backend unavailable'),
      defaultIfEmpty('Backend unavailable'),
      catchError(() => of('Backend unavailable')),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(status => this.backendStatus.set(status));
  }
}
