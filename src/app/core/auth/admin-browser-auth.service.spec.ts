import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';
import { AdminBrowserAuthService, advertisementDraftPermission, redemptionWritePermission } from './admin-browser-auth.service';

const endpoint = '/api/admin/auth';
const csrf = { 'X-Wayhunter-CSRF': 'fixture-request-token' };
const browserSession = () => ({
  userId: 'fixture-admin',
  expiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
  permissions: [],
});

describe('Admin browser authentication', () => {
  function setup(protocol = 'https:') {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DOCUMENT, useValue: { location: { protocol } } },
        { provide: Router, useValue: { url: '/login' } },
      ],
    });
    return TestBed.inject(AdminBrowserAuthService);
  }

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('never sends credentials or session requests over HTTP', async () => {
    const auth = setup('http:');
    expect(await auth.verify()).toBe(false);
    expect(await auth.login('admin@example.test', 'fixture-password')).toBe('unavailable');
  });

  it('confirms a cookie session after login and revokes it on logout', async () => {
    const auth = setup();
    const http = TestBed.inject(HttpTestingController);
    const bootstrap = auth.verify();
    http.expectOne(`${endpoint}/session`).flush(null, { status: 401, statusText: 'Unauthorized', headers: csrf });
    expect(await bootstrap).toBe(false);
    expect(auth.ready()).toBe(true);

    const login = auth.login('admin@example.test', 'fixture-password');
    await Promise.resolve();
    const post = http.expectOne(`${endpoint}/login`);
    expect(post.request.body).toEqual({ email: 'admin@example.test', password: 'fixture-password' });
    expect(post.request.withCredentials).toBe(true);
    expect(post.request.headers.get('X-Wayhunter-CSRF')).toBe(csrf['X-Wayhunter-CSRF']);
    post.flush(browserSession());
    expect(auth.session()).toBeNull();
    await Promise.resolve();
    const metadata = browserSession();
    http.expectOne(`${endpoint}/session`).flush(metadata, { headers: csrf });
    expect(await login).toBe('signed-in');
    expect(auth.session()).toEqual(metadata);

    const logout = auth.logout();
    expect(auth.session()).toBeNull();
    const request = http.expectOne(`${endpoint}/logout`);
    expect(request.request.headers.get('X-Wayhunter-CSRF')).toBe(csrf['X-Wayhunter-CSRF']);
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(await logout).toBe(true);
  });

  it('posts voucher decisions to the backend Coins Wallet approval route', async () => {
    const auth = setup();
    const http = TestBed.inject(HttpTestingController);
    const bootstrap = auth.verify();
    http.expectOne(`${endpoint}/session`).flush(null, {
      status: 401, statusText: 'Unauthorized', headers: csrf,
    });
    await bootstrap;

    const login = auth.login('admin@example.test', 'fixture-password');
    await Promise.resolve();
    http.expectOne(`${endpoint}/login`).flush(null);
    await Promise.resolve();
    http.expectOne(`${endpoint}/session`).flush({
      ...browserSession(), permissions: [redemptionWritePermission],
    }, { headers: csrf });
    expect(await login).toBe('signed-in');

    const decision = auth.changeRedemption('fixture-request', 'fixture-admin', {
      kind: 'approve', decisionId: 'fixture-decision', reason: 'Reviewed for the demo.',
    });
    http.expectOne(`${endpoint}/session`).flush({
      ...browserSession(), permissions: [redemptionWritePermission],
    }, { headers: csrf });
    await new Promise(resolve => setTimeout(resolve, 0));
    const request = http.expectOne('/api/admin/coins-wallet/vouchers/requests/fixture-request/approve');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-Wayhunter-CSRF')).toBe(csrf['X-Wayhunter-CSRF']);
    expect(request.request.body).toEqual({ decisionId: 'fixture-decision', reason: 'Reviewed for the demo.' });
    request.flush({ requestId: 'fixture-request', status: 1 });
    await expect(decision).resolves.toEqual({ requestId: 'fixture-request', status: 1 });
  });

  it('restores from the server and clears access when the server revokes it', async () => {
    const auth = setup();
    const http = TestBed.inject(HttpTestingController);
    const restore = auth.verify();
    const request = http.expectOne(`${endpoint}/session`);
    expect(request.request.withCredentials).toBe(true);
    request.flush(browserSession(), { headers: csrf });
    expect(await restore).toBe(true);

    const revalidation = auth.verify();
    http.expectOne(`${endpoint}/session`).flush(null, { status: 403, statusText: 'Forbidden', headers: csrf });
    expect(await revalidation).toBe(false);
    expect(auth.session()).toBeNull();
  });

  it('rejects expired session metadata', async () => {
    const auth = setup();
    const verify = auth.verify();
    TestBed.inject(HttpTestingController).expectOne(`${endpoint}/session`).flush({
      ...browserSession(), expiresAtUtc: new Date(0).toISOString(),
    }, { headers: csrf });
    expect(await verify).toBe(false);
    expect(auth.session()).toBeNull();
  });

  it('drops expired access while session revalidation is still pending', async () => {
    vi.useFakeTimers();
    try {
      const auth = setup();
      const http = TestBed.inject(HttpTestingController);
      const verify = auth.verify();
      http.expectOne(`${endpoint}/session`).flush({
        ...browserSession(), expiresAtUtc: new Date(Date.now() + 1000).toISOString(),
      }, { headers: csrf });
      expect(await verify).toBe(true);
      await vi.advanceTimersByTimeAsync(1000);
      expect(auth.session()).toBeNull();
      const refresh = auth.verify();
      http.expectOne(`${endpoint}/session`).flush(null, { status: 401, statusText: 'Unauthorized' });
      expect(await refresh).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not send a draft prepared under a different Admin session', async () => {
    const auth = setup();
    const http = TestBed.inject(HttpTestingController);
    const write = auth.createAdvertisementDraft({
      title: 'Test draft', imageUrl: 'https://example.invalid/banner.png', destinationUrl: null,
      startAtUtc: '2026-12-01T09:00:00Z', endAtUtc: '2026-12-01T12:00:00Z', placement: 1,
    }, 'fixture-operation', 'previous-admin');
    http.expectOne(`${endpoint}/session`).flush({
      ...browserSession(), permissions: [advertisementDraftPermission],
    }, { headers: csrf });
    await expect(write).rejects.toMatchObject({ status: 403 });
    http.expectNone('/api/admin/advertisements/drafts');
  });

  it.each([[401, 'invalid'], [403, 'unauthorized'], [503, 'unavailable']])(
    'maps login status %s to %s without granting access',
    async (status, expected) => {
      const auth = setup();
      const http = TestBed.inject(HttpTestingController);
      const bootstrap = auth.verify();
      http.expectOne(`${endpoint}/session`).flush(null, { status: 401, statusText: 'Unauthorized', headers: csrf });
      await bootstrap;
      const login = auth.login('admin@example.test', 'fixture-password');
      await Promise.resolve();
      http.expectOne(`${endpoint}/login`).flush(null, { status, statusText: 'Rejected' });
      await Promise.resolve();
      http.expectOne(`${endpoint}/session`).flush(null, { status: 401, statusText: 'Unauthorized', headers: csrf });
      expect(await login).toBe(expected);
      expect(auth.session()).toBeNull();
    },
  );
});
