import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { defer, of, Subject } from 'rxjs';
import { adminCatalogMessages, adminCatalogRead } from '../../core/http/admin-catalog-read';
import { scopedAdminRead } from '../../core/http/admin-read-state';
import { AdminPublishedPlacesApiService, publishedPlacesPermission } from './admin-published-places-api.service';

const catalogMessages = {
  unavailable: 'Admin Places catalog unavailable. Authorized access and a verified catalog service are required.',
  loading: 'Loading the Places catalog…',
  empty: 'No places are available in the catalog.',
  error: 'The Places catalog could not be loaded.',
  denied: 'Access denied. Your session cannot read published places.',
  ready: 'Published places.',
  'no-results': 'No places match the current filters.',
} as const;

@Component({
  standalone: true,
  selector: 'wayhunter-places-page',
  templateUrl: './places.page.html',
  styleUrl: './places.page.scss',
})
export class PlacesPage {
  protected readonly live = inject(ActivatedRoute, { optional: true })?.parent?.routeConfig?.path === 'admin';
  protected readonly catalogSections = ['Published places', 'Pending review', 'Hidden places'];
  protected readonly page = signal(1);
  private readonly filters = signal({ search: '', district: '' });
  private readonly refresh = new Subject<void>();
  private readonly api = this.live ? inject(AdminPublishedPlacesApiService) : null;
  protected readonly result = toSignal(this.api
    ? scopedAdminRead(publishedPlacesPermission, defer(() => {
      const { search, district } = this.filters();
      return this.api!.list(this.page(), search, district);
    }), this.refresh)
    : of({ kind: 'unavailable' } as const), { requireSync: true });
  protected readonly selectedId = signal<string | null>(null);
  private readonly detailRevision = signal(0);
  protected readonly detail = adminCatalogRead(publishedPlacesPermission, () => {
    this.detailRevision();
    const id = this.selectedId();
    return this.api && id ? () => this.api!.detail(id) : null;
  }, true);
  protected readonly detailMessages = { ...adminCatalogMessages, unavailable: 'Place details are unavailable.' };
  protected readonly selected = computed(() => {
    const detail = this.detail();
    return detail.kind === 'ready' ? detail.data : undefined;
  });

  protected refreshDetails(): void {
    this.detailRevision.update(revision => revision + 1);
  }
  protected readonly catalogState = computed<keyof typeof catalogMessages>(() => {
    const result = this.result();
    if (result.kind !== 'ready') return result.kind;
    if (result.data.items.length) return 'ready';
    const { search, district } = this.filters();
    return search || district ? 'no-results' : 'empty';
  });
  protected readonly catalogMessages = catalogMessages;

  protected search(search: string, district: string): void {
    this.filters.set({ search: search.trim(), district: district.trim() });
    this.goTo(1);
  }

  protected goTo(page: number): void {
    this.selectedId.set(null);
    this.page.set(page);
    this.refresh.next();
  }
}
