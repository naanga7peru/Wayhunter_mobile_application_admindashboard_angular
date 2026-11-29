import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { adminCatalogMessages, adminCatalogRead, hasNextAdminPage } from '../../core/http/admin-catalog-read';
import { UiButton } from '../../shared/ui/button';
import { UiCard } from '../../shared/ui/card';
import { StatusTone, UiStatusBadge } from '../../shared/ui/status-badge';
import { AdminCampaignApi, campaignStatuses, campaignTypes } from './admin-campaign-api';

@Component({
  selector: 'wh-live-campaigns',
  imports: [DatePipe, DecimalPipe, UiButton, UiCard, UiStatusBadge],
  templateUrl: './live-campaigns.html',
  styleUrl: './live-campaigns.scss',
})
export class LiveCampaigns {
  private readonly api = inject(AdminCampaignApi);
  protected readonly messages = { ...adminCatalogMessages, unavailable: 'Campaign management unavailable.' };
  protected readonly types = campaignTypes;
  protected readonly statuses = campaignStatuses;
  protected readonly tones: readonly StatusTone[] = ['neutral', 'info', 'success', 'warning', 'neutral'];
  protected readonly hasNext = hasNextAdminPage;
  protected readonly pageQuery = signal({ page: 1 });
  protected readonly campaignSearch = signal('');
  protected readonly campaignStatus = signal('');
  protected readonly sponsorSearch = signal('');
  protected readonly selection = signal<{ id: string } | null>(null);
  protected readonly sponsorRevision = signal(0);

  protected readonly campaigns = adminCatalogRead(this.api.permission, () => {
    const { page } = this.pageQuery();
    return () => this.api.list(page);
  }, true);
  protected readonly detail = adminCatalogRead(this.api.permission, () => {
    const selection = this.selection();
    return selection ? () => this.api.detail(selection.id) : null;
  }, true);
  protected readonly sponsors = adminCatalogRead(this.api.sponsorPermission, () => {
    this.sponsorRevision();
    return () => this.api.sponsors();
  }, true);

  protected readonly sponsorNames = computed(() => {
    const state = this.sponsors();
    return new Map(state.kind === 'ready' ? state.data.map(row => [row.id.toLowerCase(), row.name]) : []);
  });
  protected readonly visibleCampaigns = computed(() => {
    const list = this.campaigns();
    if (list.kind !== 'ready') return [];
    const search = this.campaignSearch().trim().toLowerCase();
    const status = this.campaignStatus();
    const sponsors = this.sponsorNames();
    return list.data.items.filter(row =>
      (!status || String(row.status) === status) &&
      [row.id, row.targetDistrict ?? '', sponsors.get(row.sponsorId.toLowerCase()) ?? row.sponsorId]
        .some(value => value.toLowerCase().includes(search)),
    );
  });
  protected readonly visibleSponsors = computed(() => {
    const directory = this.sponsors();
    if (directory.kind !== 'ready') return [];
    const search = this.sponsorSearch().trim().toLowerCase();
    return directory.data.filter(row => row.name.toLowerCase().includes(search));
  });

  protected refreshSponsors(): void {
    this.sponsorRevision.update(revision => revision + 1);
  }

  protected changePage(page: number): void {
    this.selection.set(null);
    this.pageQuery.set({ page });
  }
}
