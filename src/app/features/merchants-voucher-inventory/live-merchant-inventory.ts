import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { adminCatalogMessages, adminCatalogRead, hasNextAdminPage } from '../../core/http/admin-catalog-read';
import { isApiGuid } from '../../core/http/is-api-guid';
import { UiButton } from '../../shared/ui/button';
import { UiCard } from '../../shared/ui/card';
import { AdminMerchantInventoryApi } from './data-access/admin-merchant-inventory-api';

@Component({
  selector: 'wh-live-merchant-inventory',
  imports: [UiButton, UiCard, DatePipe, DecimalPipe, NgTemplateOutlet],
  templateUrl: './live-merchant-inventory.html',
  styleUrl: './live-merchant-inventory.scss',
})
export class LiveMerchantInventory {
  private readonly api = inject(AdminMerchantInventoryApi);
  protected readonly messages = adminCatalogMessages;
  protected readonly hasNext = hasNextAdminPage;
  protected readonly merchantQuery = signal({ page: 1 });
  protected readonly merchantSearch = signal('');
  protected readonly offerSelection = signal({ merchantId: '', page: 1 });
  protected readonly stockQuery = signal({ page: 1, offerId: '' });
  protected readonly invalidOffer = signal(false);

  protected readonly merchants = adminCatalogRead(this.api.merchantPermission, () => {
    const { page } = this.merchantQuery();
    return () => this.api.merchants(page);
  });
  protected readonly merchant = computed(() => {
    const state = this.merchants();
    return state.kind === 'ready'
      ? state.data.items.find(row => row.merchantId === this.offerSelection().merchantId)
      : undefined;
  });
  protected readonly visibleMerchants = computed(() => {
    const directory = this.merchants();
    if (directory.kind !== 'ready') return [];
    const query = this.merchantSearch().trim().toLowerCase();
    return directory.data.items.filter(row => row.name.toLowerCase().includes(query));
  });
  protected readonly offers = adminCatalogRead(this.api.merchantPermission, () => {
    const { page } = this.offerSelection();
    const id = this.merchant()?.merchantId;
    return id ? () => this.api.offers(id, page) : null;
  }, true);
  protected readonly stock = adminCatalogRead(this.api.stockPermission, () => {
    const { page, offerId } = this.stockQuery();
    return () => this.api.stock(page, offerId);
  }, true);

  protected readonly changeMerchantPage = (page: number): void => {
    this.offerSelection.set({ merchantId: '', page: 1 });
    this.merchantQuery.set({ page });
  };
  protected readonly changeOfferPage = (page: number): void => {
    this.offerSelection.update(selection => ({ ...selection, page }));
  };

  protected readonly changeStockPage = (page: number): void => {
    this.stockQuery.set({ page, offerId: '' });
  };

  protected refreshStock(page: number): void {
    this.stockQuery.update(query => ({ ...query, page }));
  }

  protected findOffer(value: string): void {
    const offerId = value.trim();
    this.invalidOffer.set(Boolean(offerId && !isApiGuid(offerId)));
    if (!this.invalidOffer()) this.stockQuery.set({ page: 1, offerId });
  }
}
