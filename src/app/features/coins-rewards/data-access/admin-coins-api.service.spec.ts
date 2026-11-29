import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { lastValueFrom } from 'rxjs';
import { adminReadState } from '../../../core/http/admin-read-state';
import { AdminAccessService } from '../../../core/permissions/admin-access.service';
import { environment } from '../../../../environments/environment';
import { AdminCoinsApiService } from './admin-coins-api.service';

describe('Coins Admin operations reads', () => {
  const operations = environment.apiBaseUrl + '/api/admin/coins-wallet/reports/operations';

  function configure(allowed: boolean) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: AdminAccessService, useValue: { decide: () => ({ allowed }) } }],
    });
    return TestBed.inject(AdminCoinsApiService);
  }

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('reports access denied without making a request when the local Admin gate blocks', async () => {
    const api = configure(false);
    await expect(lastValueFrom(adminReadState(api.operations()))).resolves.toEqual({ kind: 'denied' });
    TestBed.inject(HttpTestingController).expectNone(operations);
  });

  it('preserves real zeros in a valid operations report', async () => {
    const api = configure(true);
    const state = lastValueFrom(adminReadState(api.operations()));
    const data = {
      mintedCoins: 0, debitedCoins: 0, currentReservedCoins: 0, releasedReservationCoins: 0,
      pendingVoucherRequests: 0, approvedUnissuedRequests: 0, failedIssuances: 0, reconciliationExceptionCount: 0,
    };
    TestBed.inject(HttpTestingController).expectOne({ method: 'GET', url: operations }).flush(data);
    await expect(state).resolves.toEqual({ kind: 'ready', data });
  });

  it.each([[403, 'denied'], [503, 'unavailable'], [500, 'error']] as const)(
    'does not substitute data when the server returns %d', async (status, kind) => {
      const api = configure(true);
      const state = lastValueFrom(adminReadState(api.operations()));
      TestBed.inject(HttpTestingController).expectOne(operations).flush(null, { status, statusText: 'Failed' });
      await expect(state).resolves.toEqual({ kind });
    },
  );
});
