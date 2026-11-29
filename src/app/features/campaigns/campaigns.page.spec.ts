import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';

describe('Campaigns preview route', () => {
  it('shows the sign-in state without loading records', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    const harness = await RouterTestingHarness.create('/preview/campaigns');
    expect(harness.routeNativeElement?.textContent).toContain('Sign in to view campaigns and sponsors');
    expect(harness.routeNativeElement?.querySelector('wh-live-campaigns')).toBeNull();
    TestBed.inject(HttpTestingController).verify();
  });
});
