import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { adminCatalogMessages, adminCatalogRead, hasNextAdminPage } from '../../core/http/admin-catalog-read';
import { AdminHazardCatalogApi } from './data-access/admin-hazard-catalog-api';

@Component({
  standalone: true,
  selector: 'wayhunter-hazards-page',
  imports: [DatePipe],
  templateUrl: './hazards.page.html',
  styleUrl: './hazards.page.scss',
})
export class HazardsPage {
  private readonly api = inject(AdminHazardCatalogApi);
  protected readonly live = inject(ActivatedRoute, { optional: true })?.parent?.routeConfig?.path === 'admin';
  protected readonly query = signal({ page: 1, status: '' });
  protected readonly search = signal('');
  private readonly revision = signal(0);
  protected readonly selected = signal<string | null>(null);
  protected readonly hasNext = hasNextAdminPage;
  protected readonly messages = { ...adminCatalogMessages, unavailable: 'Hazard service unavailable' };

  protected readonly reports = adminCatalogRead(this.api.permission, () => {
    if (!this.live) return null;
    this.revision();
    const { page, status } = this.query();
    return () => this.api.list(page, status);
  });

  protected readonly detail = adminCatalogRead(this.api.permission, () => {
    this.revision();
    const id = this.selected();
    return id ? () => this.api.detail(id) : null;
  }, true);

  protected readonly visibleReports = computed(() => {
    const state = this.reports();
    if (state.kind !== 'ready') return [];
    const search = this.search().trim().toLowerCase();
    return state.data.items.filter(report => report.hazardId.toLowerCase().includes(search));
  });

  protected refresh(): void {
    this.revision.update(value => value + 1);
  }

  protected changePage(page: number, status = this.query().status): void {
    this.selected.set(null);
    this.query.set({ page, status });
  }
}
