import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AdminDashboardApiService } from './admin-dashboard-api.service';

describe('Admin Dashboard overview API', () => {
  beforeEach(() => TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('preserves verified zeros and uses the browser session', async () => {
    const read = firstValueFrom(TestBed.inject(AdminDashboardApiService).readOverview());
    const request = TestBed.inject(HttpTestingController).expectOne('/api/admin/dashboard/overview');
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ activeVerifiedAccounts: 2, activeTrips: 0 });
    expect(await read).toEqual({ activeVerifiedAccounts: 2, activeTrips: 0 });
  });

  it('rejects a response with a missing count instead of substituting zero', async () => {
    const read = firstValueFrom(TestBed.inject(AdminDashboardApiService).readOverview());
    TestBed.inject(HttpTestingController).expectOne('/api/admin/dashboard/overview')
      .flush({ activeVerifiedAccounts: 2 });
    await expect(read).rejects.toThrow('Invalid Dashboard');
  });
});
