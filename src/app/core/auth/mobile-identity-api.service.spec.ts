import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { appConfig } from '../../app.config';
import { ApiError } from '../http/api-error';
import { MobileIdentityApiService } from './mobile-identity-api.service';

const loginUrl = `${environment.apiBaseUrl}/api/mobile/identity/login`;
const logoutUrl = `${environment.apiBaseUrl}/api/mobile/auth/logout`;
const credentials = { email: 'traveler@example.test', password: 'fixture-only' };

describe('Mobile identity adapter and Admin boundary', () => {
  let api: MobileIdentityApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(MobileIdentityApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it.each([{}, { role: 'Admin' }])('denies all 17 Admin routes after mobile login with extra fields %j', async extraFields => {
    const harness = await RouterTestingHarness.create('/login');
    const response = {
      userId: 'fixture-user',
      accessToken: 'fixture-token',
      expiresAtUtc: '2099-01-01T00:00:00Z',
    };
    const result = firstValueFrom(api.signIn({ ...credentials, ...extraFields }));
    const request = http.expectOne({ method: 'POST', url: loginUrl });
    expect(request.request.body).toEqual(credentials);
    expect(request.request.credentials).toBe('omit');
    expect(request.request.redirect).toBe('error');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ ...response, ...extraFields });
    expect(await result).toMatchObject(response);

    const router = TestBed.inject(Router);
    const modules = router.config.find(route => route.path === 'admin')!.children!
      .filter(route => route.path);
    expect(modules).toHaveLength(17);
    for (const module of modules) {
      await harness.navigateByUrl(`/admin/${module.path}`);
      expect(router.url).toBe('/login');
      expect(harness.routeNativeElement?.textContent).toContain('Sign-in unavailable');
    }
  });

  it.each([
    [400, 'Bad Request'],
    [401, 'Unauthorized'],
    [403, 'Forbidden'],
    [429, 'Too Many Requests'],
    [500, 'Internal Server Error'],
    [503, 'Service Unavailable'],
  ])('normalizes HTTP %s without forwarding response messages or retrying', async (status, statusText) => {
    const result = firstValueFrom(api.signIn(credentials));
    http.expectOne(loginUrl).flush({ message: 'fixture diagnostic' }, { status, statusText });
    await expect(result).rejects.toEqual(new ApiError(status));
    http.expectNone(loginUrl);
  });

  it('normalizes a network failure without retrying', async () => {
    const result = firstValueFrom(api.signIn(credentials));
    http.expectOne(loginUrl).error(new ProgressEvent('error'));
    await expect(result).rejects.toMatchObject({ status: 0, message: 'The API could not be reached.' });
    http.expectNone(loginUrl);
  });

  it('uses the bearer header and no body to revoke a session', async () => {
    const result = firstValueFrom(api.revokeSession('fixture-token'));
    const request = http.expectOne({ method: 'POST', url: logoutUrl });
    expect(request.request.headers.get('Authorization')).toBe('Bearer fixture-token');
    expect(request.request.body).toBeNull();
    request.flush(null, { status: 204, statusText: 'No Content' });
    await expect(result).resolves.toBeNull();
  });

  it.each(['missing', 'expired', 'revoked'])('surfaces a 401 for a %s mobile session', async state => {
    const result = firstValueFrom(api.revokeSession(state === 'missing' ? '' : `fixture-${state}`));
    http.expectOne(logoutUrl).flush(
      { code: 'authentication_required', message: 'Authentication is required.', correlationId: 'fixture' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await expect(result).rejects.toMatchObject({ status: 401, code: 'authentication_required' });
  });
});
