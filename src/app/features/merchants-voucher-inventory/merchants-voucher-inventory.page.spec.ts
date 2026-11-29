import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';

describe('Merchant inventory preview route', () => {
  it('shows the sign-in state without loading records', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    const harness = await RouterTestingHarness.create('/preview/merchants-voucher-inventory');
    expect(harness.routeNativeElement?.textContent).toContain('Sign in to view merchant and voucher inventory');
    expect(harness.routeNativeElement?.querySelector('wh-live-merchant-inventory')).toBeNull();
    TestBed.inject(HttpTestingController).verify();
  });
});
