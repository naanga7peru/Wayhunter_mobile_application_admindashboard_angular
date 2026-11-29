import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminBrowserAuthService, AdminBrowserSession } from '../../core/auth/admin-browser-auth.service';
import { MERCHANT_CATALOG_PERMISSION, voucherStockReadPermission } from './data-access/admin-merchant-inventory-api';
import { LiveMerchantInventory } from './live-merchant-inventory';

const testPermission = MERCHANT_CATALOG_PERMISSION;
const stockUrl = '/api/admin/coins-wallet/vouchers/stock?page=1&pageSize=20';
const merchantsUrl = '/api/admin/coins-wallet/merchants';
const query = '?page=1&pageSize=20';
const merchantId = '12d0c123-8e87-4ff1-ba76-51d8bcec33b1';
const offerId = 'd487d201-dcc3-4777-a523-abbd128fc310';
const date = '2026-11-29T10:00:00Z';
const stock = { offerId, offerCode: 'OFFER-10', costCoins: 10000, referenceValueLkr: 100,
  isActive: true, validFromUtc: date, validUntilUtc: date, availableStock: 9 };
const result = (items: unknown[], totalCount = items.length, page = 1) => ({ items, totalCount, page, pageSize: 20 });
const stockResult = (items: unknown[], totalCount = items.length, page = 1) => ({ items, totalCount, page, pageSize: 20 });
const merchant = {
  merchantId, name: 'Directory merchant', createdAtUtc: date, updatedAtUtc: date,
  verifiedAtUtc: null, verificationReason: null,
};

describe('ADM-12 authenticated inventory', () => {
  let fixture: ComponentFixture<LiveMerchantInventory>;
  let http: HttpTestingController;
  let view: HTMLElement;
  const session = signal<AdminBrowserSession | null>(null);

  async function open(permissions: readonly string[] = [voucherStockReadPermission]) {
    session.set({ userId: 'admin', permissions, expiresAtUtc: new Date(Date.now() + 60_000).toISOString() });
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AdminBrowserAuthService, useValue: { session, invalidateReadSession: () => session.set(null) } },
    ] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LiveMerchantInventory);
    view = fixture.nativeElement;
    await render();
  }

  async function render() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('shows loading then maps live stock, pages by totalCount and removes rows on session loss', async () => {
    await open();
    expect(view.textContent).toContain('Loading');
    const request = http.expectOne(stockUrl);
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush(stockResult([stock], 21));
    await render();
    expect(view.textContent).toContain('OFFER-10');
    expect(view.textContent).toContain('10,000');
    expect(view.textContent).toContain('100.00');
    view.querySelector<HTMLButtonElement>('nav button:last-child')!.click();
    await render();
    http.expectOne(stockUrl.replace('page=1', 'page=2')).flush(stockResult([], 0, 2));
    await render();
    expect(view.textContent).toContain('No voucher stock offers');
    expect(view.textContent).toContain('Page 2');
    session.set(null);
    await render();
    expect(view.querySelector('nav')).toBeNull();
    expect(view.textContent).toContain('Sign in again');
  });

  it('shows merchant details and protected offer data under a configured test grant', async () => {
    await open([testPermission]);
    http.expectOne({ method: 'GET', url: merchantsUrl + query }).flush(result([merchant]));
    await render();
    view.querySelector<HTMLButtonElement>('tbody button')!.click();
    await render();
    http.expectOne({ method: 'GET', url: merchantsUrl + '/' + merchantId + '/offers' + query }).flush(
      result([{ ...stock, merchantId, verifiedAtUtc: date }]),
    );
    await render();
    expect(view.textContent).toContain(merchantId);
    expect(view.textContent).toContain('OFFER-10');
    // A merchant grant does not authorize display of stock totals or make a stock GET.
    expect(view.querySelector('table[aria-label="Merchant offers"]')?.textContent).not.toContain('Available stock');
    http.expectNone(stockUrl);
  });

  it('issues no calls when the session has no module grant', async () => {
    await open([]);
    expect(view.textContent).toContain('Access denied');
    http.expectNone(() => true);
  });

  for (const [status, message] of [
    [401, 'Sign in again'], [403, 'Access denied'], [503, 'Voucher stock unavailable'],
    [0, 'could not be reached'],
  ] as const) {
    it('displays the state for HTTP ' + status, async () => {
      await open();
      const request = http.expectOne({ method: 'GET', url: stockUrl });
      if (status === 0) request.error(new ProgressEvent('error'));
      else request.flush(null, { status, statusText: 'Failure' });
      await render();
      expect(view.textContent).toContain(message);
    });
  }

  it('supports the Backend paged stock response and optional exact-offer filter', async () => {
    await open([voucherStockReadPermission]);
    http.expectOne(stockUrl).flush(stockResult([stock]));
    await render();
    expect(view.textContent).toContain('OFFER-10');
    expect(view.textContent).toContain('Available stock');
    const input = view.querySelector<HTMLInputElement>('#voucher-stock-offer')!;
    input.value = offerId;
    view.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await render();
    http.expectOne(stockUrl + '&offerId=' + offerId).flush(stockResult([stock]));
    await render();
    expect(view.textContent).toContain('OFFER-10');
    http.expectNone(request => request.method !== 'GET');
  });

  it('rejects a malformed stock count', async () => {
    await open();
    http.expectOne(stockUrl).flush(stockResult([{ ...stock, availableStock: '9' }]));
    await render();
    expect(view.textContent).toContain('could not be loaded');
    expect(view.querySelector('tbody')).toBeNull();
  });

  it('makes no stock request without vouchers.stock.read, even when merchants.read is present', async () => {
    await open([testPermission]);
    expect(view.textContent).toContain('Access denied');
    http.expectNone(stockUrl);
    http.expectOne(merchantsUrl + query).flush(result([]));
    await render();
  });

  it('handles exact-offer access denial and rejects the retired legacy stock contract', async () => {
    await open([voucherStockReadPermission]);
    http.expectOne(stockUrl).flush(stockResult([]));
    await render();
    const submit = () => {
      view.querySelector<HTMLInputElement>('#voucher-stock-offer')!.value = offerId;
      view.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    };
    submit();
    await render();
    const exact = stockUrl + '&offerId=' + offerId;
    http.expectOne(exact).flush(null, { status: 404, statusText: 'Not Found' });
    await render();
    expect(view.textContent).toContain('record was not found');
    submit();
    await render();
    http.expectOne(exact).flush({ items: [{ offerId, unassignedUnexpired: 2, assigned: 3, unassignedExpired: 4 }], hasNext: false });
    await render();
    expect(view.textContent).toContain('could not be loaded');
    expect(view.querySelector('table[aria-label="Voucher stock by offer"]')).toBeNull();
    http.expectNone(request => request.method !== 'GET');
  });

  it('rejects an exact-offer response containing a different offer ID', async () => {
    await open([voucherStockReadPermission]);
    http.expectOne(stockUrl).flush(stockResult([]));
    await render();
    view.querySelector<HTMLInputElement>('#voucher-stock-offer')!.value = offerId;
    view.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await render();
    http.expectOne(stockUrl + '&offerId=' + offerId).flush(stockResult([{ ...stock, offerId: merchantId }]));
    await render();
    expect(view.textContent).toContain('could not be loaded');
  });

  describe.each(['directory', 'offers'])('%s read', section => {
    it.each([
      [200, section === 'directory' ? 'No merchants on this page' : 'No offers on this page'],
      [401, 'Sign in again'], [403, 'Access denied'], [503, 'unavailable'], [0, 'could not be reached'],
    ])('handles HTTP %s without synthetic results', async (status, message) => {
      await open([testPermission]);
      const directory = http.expectOne({ method: 'GET', url: merchantsUrl + query });
      if (section === 'offers') {
        directory.flush(result([merchant]));
        await render();
        view.querySelector<HTMLButtonElement>('tbody button')!.click();
        await render();
      }
      expect(view.textContent).toContain('Loading');
      const request = section === 'directory' ? directory : http.expectOne({
        method: 'GET', url: merchantsUrl + '/' + merchantId + '/offers' + query,
      });
      if (status === 200) request.flush(result([]));
      else if (status === 0) request.error(new ProgressEvent('error'));
      else request.flush(null, { status, statusText: 'Failure' });
      await render();
      expect(view.textContent).toContain(message);
      expect(view.querySelector('table[aria-label="Merchant offers"]')).toBeNull();
    });
  });
});
