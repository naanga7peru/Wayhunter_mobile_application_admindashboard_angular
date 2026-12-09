import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, OnDestroy } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import {
  adminCatalogMessages,
  adminCatalogRead,
  hasNextAdminPage
} from '../../core/http/admin-catalog-read';

import { AdminBrowserAuthService } from '../../core/auth/admin-browser-auth.service';
import { AdminHazardCatalogApi } from './data-access/admin-hazard-catalog-api';

import {
  AdminHazardApiService,
  HAZARD_MODERATION_PERMISSION
} from './data-access/admin-hazard-api.service';

@Component({
  standalone: true,
  selector: 'wayhunter-hazards-page',
  imports: [DatePipe],
  templateUrl: './hazards.page.html',
  styleUrl: './hazards.page.scss',
})
export class HazardsPage implements OnDestroy {
  private readonly api = inject(AdminHazardCatalogApi);
  private readonly moderationApi = inject(AdminHazardApiService);
  private readonly auth = inject(AdminBrowserAuthService);

  protected readonly live =
    inject(ActivatedRoute, { optional: true })
      ?.parent?.routeConfig?.path === 'admin';

  protected readonly query = signal({ page: 1, status: '' });
  protected readonly search = signal('');
  private readonly revision = signal(0);

  protected readonly selected = signal<string | null>(null);
  protected readonly hasNext = hasNextAdminPage;

  protected readonly messages = {
    ...adminCatalogMessages,
    unavailable: 'Hazard service unavailable'
  };

  protected readonly resolutionReason = signal('');
  protected readonly busy = signal(false);
  protected readonly successMessage = signal('');
  protected readonly errorMessage = signal('');
  protected readonly photoUrl = signal<string | null>(null);
  protected readonly photoState = signal<'idle' | 'loading' | 'ready' | 'unavailable' | 'unauthorized' | 'denied' | 'error'>('idle');
  private photoRequest = 0;

  private clearPhoto(): void {
    this.photoRequest++;
    const url = this.photoUrl();
    if (url) URL.revokeObjectURL(url);
    this.photoUrl.set(null);
    this.photoState.set('idle');
  }

  ngOnDestroy(): void { this.clearPhoto(); }

  private async loadPhoto(hazardId: string): Promise<void> {
    this.clearPhoto();
    const request = this.photoRequest;
    this.photoState.set('loading');
    try {
      const blob = await firstValueFrom(this.api.photo(hazardId));
      if (request !== this.photoRequest || this.selected() !== hazardId) return;
      if (blob.type !== 'image/jpeg' || !blob.size) { this.photoState.set('error'); return; }
      this.photoUrl.set(URL.createObjectURL(blob));
      this.photoState.set('ready');
    } catch (error) {
      if (request !== this.photoRequest) return;
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      this.photoState.set(status === 404 ? 'unavailable' : status === 401 ? 'unauthorized' : status === 403 ? 'denied' : 'error');
    }
  }

  protected readonly reports = adminCatalogRead(
    this.api.permission,
    () => {
      if (!this.live) return null;

      this.revision();

      const { page, status } = this.query();

      return () => this.api.list(page, status);
    }
  );

  protected readonly detail = adminCatalogRead(
    this.api.permission,
    () => {
      this.revision();

      const id = this.selected();

      return id ? () => this.api.detail(id) : null;
    },
    true
  );

  protected readonly visibleReports = computed(() => {
    const state = this.reports();

    if (state.kind !== 'ready') return [];

    const search = this.search().trim().toLowerCase();

    return state.data.items.filter(report =>
      report.hazardId.toLowerCase().includes(search)
    );
  });

  protected readonly canModerate = computed(() => {
    const session = this.auth.session();
    const report = this.detail();

    if (!this.live ||
        !session ||
        report.kind !== 'ready' ||
        !session.permissions.includes(
          HAZARD_MODERATION_PERMISSION
        ) ||
        Date.parse(session.expiresAtUtc) <= Date.now()) {
      return false;
    }

    if (!report.data.canModerate) {
      return false;
    }

    return Date.parse(report.data.expiresAtUtc) > Date.now();
  });

  protected readonly canVerify = computed(() => {
    const report = this.detail();
    const session = this.auth.session();

    return this.canModerate() &&
      !this.busy() &&
      report.kind === 'ready' &&
      report.data.status === 'Reported' &&
      report.data.reporterUserId !== session?.userId;
  });

  protected readonly canResolve = computed(() => {
    const report = this.detail();

    return this.canModerate() &&
      !this.busy() &&
      report.kind === 'ready' &&
      (
        report.data.status === 'Reported' ||
        report.data.status === 'Verified'
      );
  });

  protected refresh(): void {
    this.revision.update(value => value + 1);
  }

  protected changePage(
    page: number,
    status = this.query().status
  ): void {
    if (this.busy()) return;

    this.clearPhoto();
    this.selected.set(null);
    this.resolutionReason.set('');
    this.successMessage.set('');
    this.errorMessage.set('');

    this.query.set({ page, status });
  }

  protected selectReport(hazardId: string): void {
    if (this.busy()) return;

    this.resolutionReason.set('');
    this.successMessage.set('');
    this.errorMessage.set('');

    this.selected.set(hazardId);
    void this.loadPhoto(hazardId);
  }

  protected async verifyHazard(): Promise<void> {
    if (!this.canVerify()) return;

    await this.moderate('verify');
  }

  protected async resolveHazard(): Promise<void> {
    if (!this.canResolve()) return;

    const reason = this.resolutionReason().trim();

    if (!reason || reason.length > 500) {
      this.errorMessage.set(
        'Enter a resolution reason of 1 to 500 characters.'
      );
      return;
    }

    await this.moderate('resolve', reason);
  }

  private async moderate(
    action: 'verify' | 'resolve',
    reason = ''
  ): Promise<void> {
    const hazardId = this.selected();

    if (!hazardId || this.busy()) return;

    this.busy.set(true);
    this.successMessage.set('');
    this.errorMessage.set('');

    try {
      const request = action === 'verify'
        ? this.moderationApi.verifyBrowser(hazardId)
        : this.moderationApi.resolveBrowser(hazardId, reason);

      const result = await firstValueFrom(request);
      const expectedStatus = action === 'verify' ? 2 : 3;

      if (result.hazardId.toLowerCase() !==
          hazardId.toLowerCase() ||
          result.status !== expectedStatus) {
        this.errorMessage.set(
          'Unexpected response. Refresh the report to check its status.'
        );
        return;
      }

      this.successMessage.set(
        action === 'verify'
          ? 'Hazard verified successfully.'
          : 'Hazard resolved successfully.'
      );

      this.resolutionReason.set('');
    } catch {
      this.errorMessage.set(
        'Action could not be confirmed. Refresh and check the current status and permissions before retrying.'
      );
    } finally {
      this.busy.set(false);
      this.refresh();
    }
  }
}
