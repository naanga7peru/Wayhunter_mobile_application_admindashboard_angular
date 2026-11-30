import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminBrowserAuthService, AdminBrowserSession } from '../../core/auth/admin-browser-auth.service';
import { CAMPAIGN_CATALOG_PERMISSION, SPONSOR_CATALOG_PERMISSION } from './admin-campaign-api';
import { LiveCampaigns } from './live-campaigns';

const permission = CAMPAIGN_CATALOG_PERMISSION;
const sponsorPermission = SPONSOR_CATALOG_PERMISSION;
const root = '/api/admin/campaigns';
const pageOne = root + '?page=1&pageSize=20';
const id = '12d0c123-8e87-4ff1-ba76-51d8bcec33b1';
const sponsorId = 'd487d201-dcc3-4777-a523-abbd128fc310';
const row = {
  id, sponsorId, type: 2, status: 1, contentId: '134ebd01-fa17-4399-85ae-80c04300f625', targetDistrict: null,
  budgetCoins: 12500, startAtUtc: '2026-11-29T10:00:00Z', endAtUtc: '2026-11-29T12:00:00Z',
};

describe('ADM-14 authenticated campaign inventory', () => {
  let fixture: ComponentFixture<LiveCampaigns>;
  let http: HttpTestingController;
  let page: HTMLElement;
  const session = signal<AdminBrowserSession | null>(null);

  async function open(grants: readonly string[] = [permission, sponsorPermission]) {
    session.set({ userId: 'admin', expiresAtUtc: new Date(Date.now() + 60_000).toISOString(), permissions: grants });
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AdminBrowserAuthService, useValue: { session, invalidateReadSession: () => session.set(null) } },
    ] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LiveCampaigns);
    page = fixture.nativeElement;
    await render();
  }

  async function render() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('requires an authenticated Admin browser session and makes no requests', async () => {
    await open([]);
    session.set(null);
    await render();
    expect(page.textContent).toContain('Sign in again');
    http.expectNone(() => true);
  });

  it('denies a configured scope without a session grant', async () => {
    await open([]);
    expect(page.textContent).toContain('Access denied');
    http.expectNone(() => true);
  });

  it('renders validated campaign and sponsor data, fetches details, and paginates', async () => {
    await open();
    expect(page.textContent).toContain('Loading');
    const list = http.expectOne(pageOne);
    expect(list.request.withCredentials).toBe(true);
    expect(list.request.headers.has('Authorization')).toBe(false);
    list.flush({ items: [row], page: 1, pageSize: 20, totalCount: 21 });
    http.expectOne(root + '/sponsors').flush([{ id: sponsorId, name: 'Registered sponsor' }]);
    await render();
    expect(page.textContent).toContain('Registered sponsor');
    expect(page.textContent).toContain('Scheduled');
    page.querySelector<HTMLButtonElement>('tbody button')!.click();
    await render();
    http.expectOne(root + '/' + id).flush(row);
    await render();
    expect(page.textContent).toContain('12,500');
    const actions = page.querySelectorAll<HTMLButtonElement>('[aria-label="Campaign actions"] button');
    expect(actions).toHaveLength(6);
    for (const button of actions) {
      expect(button.disabled).toBe(true);
      button.click();
    }
    http.expectNone(request => request.method !== 'GET');
    page.querySelector<HTMLButtonElement>('nav button:last-child')!.click();
    await render();
    http.expectOne(root + '?page=2&pageSize=20').flush({ items: [], page: 2, pageSize: 20, totalCount: 0 });
    await render();
    expect(page.textContent).toContain('No campaigns');
    expect(page.textContent).not.toContain('12,500');
  });

  for (const [status, message] of [
    [400, 'server rejected'], [401, 'Sign in again'], [403, 'Access denied'],
    [404, 'Campaign management unavailable'], [409, 'conflicts with'], [503, 'Campaign management unavailable'],
    [0, 'could not be reached'],
  ] as const) {
    it('handles HTTP ' + status, async () => {
      await open();
      const request = http.expectOne({ method: 'GET', url: pageOne });
      if (status === 0) request.error(new ProgressEvent('error'));
      else request.flush(null, { status, statusText: 'Failure' });
      http.expectOne(root + '/sponsors').flush([]);
      await render();
      expect(page.textContent).toContain(message);
      expect(page.textContent).toContain(status === 401 ? 'Sign in again' : 'No sponsors');
    });
  }

  it('rejects malformed campaign and sponsor payloads', async () => {
    await open();
    http.expectOne(pageOne).flush({ items: [{ ...row, status: 99 }], page: 1, pageSize: 20, totalCount: 1 });
    http.expectOne(root + '/sponsors').flush([{ id: sponsorId, name: '' }]);
    await render();
    expect(page.querySelectorAll('tbody tr')).toHaveLength(0);
    expect(page.textContent).toContain('could not be loaded');
  });

  it('requires an independent sponsor grant and clears campaign data after a detail 401', async () => {
    await open([permission]);
    http.expectNone(root + '/sponsors');
    http.expectOne({ method: 'GET', url: pageOne }).flush({ items: [row], page: 1, pageSize: 20, totalCount: 1 });
    await render();
    expect(page.textContent).toContain('Access denied');
    page.querySelector<HTMLButtonElement>('tbody button')!.click();
    await render();
    http.expectOne({ method: 'GET', url: root + '/' + id }).flush(null, { status: 401, statusText: 'Unauthorized' });
    await render();
    expect(page.textContent).toContain('Sign in again');
    expect(page.querySelector('tbody')).toBeNull();
  });

  it('keeps campaign data available when the independently authorized sponsor request fails on the network', async () => {
    await open();
    http.expectOne({ method: 'GET', url: pageOne }).flush({ items: [row], page: 1, pageSize: 20, totalCount: 1 });
    http.expectOne({ method: 'GET', url: root + '/sponsors' }).error(new ProgressEvent('error'));
    await render();
    expect(page.textContent).toContain('could not be reached');
    expect(page.textContent).toContain('Scheduled');
    session.set(null);
    await render();
    expect(page.querySelector('tbody')).toBeNull();
  });

  describe.each(['detail', 'sponsors'])('%s read', section => {
    const cases: [number, string][] = [
      [section === 'detail' ? 404 : 200, section === 'detail' ? 'record was not found' : 'No sponsors found'],
      [401, 'Sign in again'], [403, 'Access denied'], [503, 'unavailable'], [0, 'could not be reached'],
    ];
    if (section === 'sponsors') cases.push([404, 'Campaign sponsors unavailable.']);
    it.each(cases)('handles HTTP %s without inventing data', async (status, message) => {
      await open();
      http.expectOne({ method: 'GET', url: pageOne }).flush({ items: [row], page: 1, pageSize: 20, totalCount: 1 });
      const sponsorRequest = http.expectOne({ method: 'GET', url: root + '/sponsors' });
      if (section === 'detail') {
        sponsorRequest.flush([]);
        await render();
        page.querySelector<HTMLButtonElement>('tbody button')!.click();
        await render();
      }
      expect(page.textContent).toContain('Loading');
      const request = section === 'sponsors' ? sponsorRequest : http.expectOne({ method: 'GET', url: root + '/' + id });
      if (status === 200) request.flush([]);
      else if (status === 0) request.error(new ProgressEvent('error'));
      else request.flush(null, { status, statusText: 'Failure' });
      await render();
      expect(page.textContent).toContain(message);
      expect(page.textContent).not.toContain('12,500');
    });
  });
});
