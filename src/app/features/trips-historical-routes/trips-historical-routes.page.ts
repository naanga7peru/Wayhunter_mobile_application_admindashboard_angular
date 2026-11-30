import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { defer, of, Subject } from 'rxjs';
import { scopedAdminRead } from '../../core/http/admin-read-state';
import { ApiClientService } from '../../core/http/api-client.service';
import { isApiGuid } from '../../core/http/is-api-guid';

interface AdminTrip {
  readonly tripId: string;
  readonly draftStatus: 0 | 1;
  readonly startDate?: string;
  readonly endDate?: string;
  readonly plannedStopCount?: number;
}

interface AdminTripPage {
  readonly items: readonly AdminTrip[];
  readonly hasNext: boolean;
}

const activityMessages = {
  unavailable: 'Trip listing unavailable. Searching and filtering trips requires an authorized Admin trip catalog.',
  loading: 'Loading trip activity…',
  empty: 'The trip catalog contains no trips.',
  error: 'Trip activity could not be loaded.',
  'no-results': 'No trips match the current search and filters.',
} as const;

@Component({
  standalone: true,
  selector: 'wayhunter-trips-historical-routes-page',
  templateUrl: './trips-historical-routes.page.html',
  styleUrl: './trips-historical-routes.page.scss',
})
export class TripsRoutesPage {
  protected readonly live = inject(ActivatedRoute, { optional: true })?.parent?.routeConfig?.path === 'admin';
  private readonly api = this.live ? inject(ApiClientService) : null;
  protected readonly page = signal(1);
  protected readonly selected = signal('');
  protected readonly invalidTrip = signal(false);
  private readonly refresh = new Subject<void>();
  protected readonly result = toSignal(this.api
    ? scopedAdminRead('trips.directory.read', defer(() => {
      const query = new URLSearchParams({ page: String(this.page()) });
      if (this.selected()) query.set('tripId', this.selected());
      return this.api!.getBrowserAdminRead<AdminTripPage>(`/api/admin/trips?${query}`, 'trips.directory.read');
    }), this.refresh)
    : of({ kind: 'unavailable' } as const), { requireSync: true });
  protected readonly draftStatuses = { 0: 'Draft', 1: 'Cancelled' };
  protected readonly tripStatuses = ['Active Trips', 'Completed Trips'];
  protected readonly activityState: keyof typeof activityMessages = 'unavailable';
  protected readonly activityMessages = activityMessages;

  protected findTrip(value: string): void {
    const tripId = value.trim();
    const valid = !tripId || isApiGuid(tripId);
    this.invalidTrip.set(!valid);
    if (!valid) return;
    this.selected.set(tripId);
    this.goTo(1);
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.refresh.next();
  }
}
