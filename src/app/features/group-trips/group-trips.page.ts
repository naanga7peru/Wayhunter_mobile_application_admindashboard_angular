import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { defer, EMPTY, of, Subject } from 'rxjs';
import { scopedAdminRead } from '../../core/http/admin-read-state';
import { isApiGuid } from '../../core/http/is-api-guid';
import { AdminSafetyApiService } from './data-access/admin-safety-api.service';
import { AdminSafetyTarget } from './models/admin-safety-summary';

const directoryMessages = {
  unavailable: 'Group trip listing unavailable. The Backend safety read requires an authorized trip and session ID.',
  loading: 'Loading group trips…',
  empty: 'The group trip directory contains no trips.',
  error: 'The group trip directory could not be loaded.',
  'no-results': 'No group trips match the current filters.',
} as const;

@Component({
  standalone: true,
  imports: [DatePipe],
  selector: 'wayhunter-group-trips-page',
  templateUrl: './group-trips.page.html',
  styleUrl: './group-trips.page.scss',
})
export class GroupTripsPage {
  protected readonly live = inject(ActivatedRoute, { optional: true })?.parent?.routeConfig?.path === 'admin';
  private readonly api = this.live ? inject(AdminSafetyApiService) : null;
  protected readonly page = signal(1);
  private readonly refreshDirectory = new Subject<void>();
  protected readonly directory = toSignal(this.api
    ? scopedAdminRead('group-trips.safety.read', defer(() => this.api!.listSessions(this.page())), this.refreshDirectory)
    : of({ kind: 'unavailable' } as const), { requireSync: true });
  protected readonly sessionSearch = signal('');
  protected readonly overview = signal<'groups' | 'membership' | 'sessions'>('sessions');
  protected readonly overviewCounts = computed(() => {
    const state = this.directory();
    if (state.kind !== 'ready') return { groups: 0, membership: 0, sessions: 0 };
    const latest = new Map<string, number>();
    for (const session of state.data.items) {
      if (!latest.has(session.tripPlanId))
        latest.set(session.tripPlanId, session.activeParticipantCount ?? 0);
    }
    return {
      groups: latest.size,
      membership: [...latest.values()].reduce((sum, count) => sum + count, 0),
      sessions: state.data.items.length,
    };
  });
  protected readonly visibleSessions = computed(() => {
    const state = this.directory();
    if (state.kind !== 'ready') return [];
    const term = this.sessionSearch().trim().toLowerCase();
    let items = state.data.items;
    if (this.overview() === 'groups') {
      const seen = new Set<string>();
      items = items.filter(session => !seen.has(session.tripPlanId) && !!seen.add(session.tripPlanId));
    } else if (this.overview() === 'membership') {
      items = items.filter(session => (session.activeParticipantCount ?? 0) > 0);
    }
    if (!term) return items;
    return items.filter(session =>
      session.tripPlanId.toLowerCase().includes(term) || session.sessionId.toLowerCase().includes(term));
  });
  protected readonly target = signal<AdminSafetyTarget | null>(null);
  protected readonly invalidTarget = signal(false);
  private readonly refresh = new Subject<void>();
  protected readonly summary = toSignal(this.api
    ? scopedAdminRead('group-trips.safety.read', defer(() => {
      const target = this.target();
      return target ? this.api!.getSessionSummary(target, true) : EMPTY;
    }), this.refresh)
    : of({ kind: 'unavailable' } as const), { requireSync: true });
  protected readonly tripStatuses = { 0: 'Draft', 1: 'Cancelled' };
  protected readonly sessionStatuses = { 1: 'Active', 2: 'Paused', 3: 'Finished' };

  protected directoryPage(page: number): void {
    this.page.set(page);
    this.refreshDirectory.next();
    if (this.target()) this.refresh.next();
  }

  protected readSummary(trip: string, session: string): void {
    const tripPlanId = trip.trim();
    const sessionId = session.trim();
    const valid = isApiGuid(tripPlanId) && isApiGuid(sessionId);
    this.invalidTarget.set(!valid);
    this.target.set(valid ? { tripPlanId, sessionId } : null);
    this.refresh.next();
  }
  protected readonly overviewAreas = [
    { label: 'Group Trips', value: 'groups' as const },
    { label: 'Membership', value: 'membership' as const },
    { label: 'Safety Sessions', value: 'sessions' as const },
  ];
  protected readonly safetySummaryFields = [
    'Trip status', 'Safety session status', 'Aggregate participant information',
    'Hazard summary', 'Separation summary', 'Check-in summary',
  ];
  protected readonly directoryState: keyof typeof directoryMessages = 'unavailable';
  protected readonly directoryMessages = directoryMessages;
}
