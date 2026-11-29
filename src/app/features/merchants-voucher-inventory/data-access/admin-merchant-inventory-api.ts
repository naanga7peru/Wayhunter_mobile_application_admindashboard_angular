import { inject, Injectable } from '@angular/core';
import { map, throwError } from 'rxjs';
import { adminPageQuery, adminRecord, decodeAdminPage, isCount, isDate } from '../../../core/http/admin-catalog-read';
import { ApiClientService } from '../../../core/http/api-client.service';
import { isApiGuid } from '../../../core/http/is-api-guid';

// The permissions are issued by AdminBrowserAuthService.session(), not hard-coded grants.
// The browser request helper verifies the active session and the Backend checks each SQL resource grant.
export const MERCHANT_CATALOG_PERMISSION = 'merchants.read';
export const voucherStockReadPermission = 'vouchers.stock.read';

const merchantsRoute = '/api/admin/coins-wallet/merchants';
const stockRoute = '/api/admin/coins-wallet/vouchers/stock';

function decodeMerchant(value: unknown) {
  const { merchantId, name, createdAtUtc, updatedAtUtc, verifiedAtUtc, verificationReason } = adminRecord(value);
  if (typeof merchantId !== 'string' || !isApiGuid(merchantId) ||
      typeof name !== 'string' || !name.trim() || !isDate(createdAtUtc) || !isDate(updatedAtUtc) ||
      (verifiedAtUtc !== null && !isDate(verifiedAtUtc)) ||
      (verificationReason !== null && typeof verificationReason !== 'string')) {
    throw new TypeError('Invalid merchant record.');
  }
  return { merchantId, name, createdAtUtc, updatedAtUtc, verifiedAtUtc, verificationReason };
}

function decodeOffer(value: unknown, expectedMerchantId: string) {
  const { merchantId, offerId, offerCode, isActive, validFromUtc, validUntilUtc, verifiedAtUtc } = adminRecord(value);
  if (typeof merchantId !== 'string' || merchantId.toLowerCase() !== expectedMerchantId.toLowerCase() ||
      typeof offerId !== 'string' || !isApiGuid(offerId) ||
      typeof offerCode !== 'string' || !offerCode.trim() || typeof isActive !== 'boolean' ||
      !isDate(validFromUtc) || !isDate(validUntilUtc) ||
      (verifiedAtUtc !== null && !isDate(verifiedAtUtc))) {
    throw new TypeError('Invalid merchant offer record.');
  }
  // Deliberately do not expose any count included in a merchant-offer response.
  // Stock counts are presented only via the separately granted, audited voucher-stock endpoint.
  return { offerId, offerCode, isActive, validFromUtc, validUntilUtc, verifiedAtUtc };
}

function decodeStock(value: unknown, exactOfferId: string) {
  const { offerId, offerCode, isActive, validFromUtc, validUntilUtc, availableStock,
    costCoins, referenceValueLkr } = adminRecord(value);
  if (typeof offerId !== 'string' || !isApiGuid(offerId) ||
      (exactOfferId && offerId.toLowerCase() !== exactOfferId.toLowerCase()) ||
      typeof offerCode !== 'string' || !offerCode.trim() || typeof isActive !== 'boolean' ||
      !isDate(validFromUtc) || !isDate(validUntilUtc) || !isCount(availableStock) ||
      !isCount(costCoins) || typeof referenceValueLkr !== 'number' ||
      !Number.isFinite(referenceValueLkr) || referenceValueLkr < 0) {
    throw new TypeError('Invalid voucher stock record.');
  }
  return { offerId, offerCode, isActive, validFromUtc, validUntilUtc, availableStock, costCoins, referenceValueLkr };
}

function decodeStockPage(value: unknown, page: number, exactOfferId: string) {
  // Both the browser and bearer stock routes use AdminVoucherStockPage (`totalCount`).
  const result = decodeAdminPage(value, page, item => decodeStock(item, exactOfferId));
  if (exactOfferId && (result.totalCount > 1 || result.items.length > 1)) {
    throw new TypeError('Invalid exact-offer stock page.');
  }
  return result;
}

@Injectable({ providedIn: 'root' })
export class AdminMerchantInventoryApi {
  private readonly api = inject(ApiClientService);
  readonly merchantPermission = MERCHANT_CATALOG_PERMISSION;
  readonly stockPermission = voucherStockReadPermission;

  merchants(page: number) {
    return this.api.getBrowserAdminRead<unknown>(`${merchantsRoute}?${adminPageQuery(page)}`, this.merchantPermission).pipe(
      map(value => decodeAdminPage(value, page, decodeMerchant)),
    );
  }

  offers(merchantId: string, page: number) {
    if (!isApiGuid(merchantId)) return throwError(() => new TypeError('Invalid merchant ID.'));
    return this.api.getBrowserAdminRead<unknown>(
      `${merchantsRoute}/${merchantId}/offers?${adminPageQuery(page)}`, this.merchantPermission,
    ).pipe(map(value => decodeAdminPage(value, page, row => decodeOffer(row, merchantId))));
  }

  stock(page: number, exactOfferId: string) {
    if (exactOfferId && !isApiGuid(exactOfferId)) {
      return throwError(() => new TypeError('Invalid offer ID.'));
    }
    const query = adminPageQuery(page);
    if (exactOfferId) query.set('offerId', exactOfferId);
    return this.api.getBrowserAdminRead<unknown>(`${stockRoute}?${query}`, this.stockPermission).pipe(
      map(value => decodeStockPage(value, page, exactOfferId)),
    );
  }
}
