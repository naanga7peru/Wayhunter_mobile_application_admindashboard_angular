import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { LiveMerchantInventory } from './live-merchant-inventory';

@Component({
  selector: 'wayhunter-merchants-voucher-inventory-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LiveMerchantInventory],
  templateUrl: './merchants-voucher-inventory.page.html',
  styleUrl: './merchants-voucher-inventory.page.scss',
})
export class MerchantsInventoryPage {
  protected readonly authenticatedWorkspace =
    inject(ActivatedRoute, { optional: true })?.parent?.routeConfig?.path === 'admin';
}
