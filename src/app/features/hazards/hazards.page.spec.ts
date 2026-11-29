import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { AdminBrowserAuthService, AdminBrowserSession } from '../../core/auth/admin-browser-auth.service';
import { HazardsPage } from './hazards.page';

const testPermission = 'hazards.read';
const endpoint = '/api/admin/hazards';
const id = '12d0c123-8e87-4ff1-ba76-51d8bcec33b1';
const date = '2026-11-29T10:00:00Z';
// PR #326: the browser hazard LIST excludes reporter identity and coordinates.
const listReport = {
  hazardId: id, status: 2, reportedAtUtc: date, photoCapturedAtUtc: date,
  expiresAtUtc: date, description: null, hasPhotoEvidence: true,
};
const report = {
  ...listReport, reporterUserId: 'reporter-1', latitude: 6, longitude: 80,
  description: 'Fallen tree', photoAssetReference: 'private-object-key',
};

describe('Hazard Management catalog', () => {
  let fixture: ComponentFixture<HazardsPage>;
  let http: HttpTestingController;
  let page: HTMLElement;
  const session = signal<AdminBrowserSession | null>(null);

  async function open() {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { parent: { routeConfig: { path: 'admin' } } } },
      { provide: AdminBrowserAuthService, useValue: { session, invalidateReadSession: () => session.set(null) } },
    ] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(HazardsPage);
    page = fixture.nativeElement;
    await render();
  }

  async function render() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => session.set({
    userId: 'admin', expiresAtUtc: new Date(Date.now() + 60_000).toISOString(), permissions: [testPermission],
  }));
  afterEach(() => http.verify());

  it('blocks signed-out browser access and keeps both decisions disabled', async () => {
    session.set(null);
    await open();
    expect(page.textContent).toContain('Sign in again');
    expect(page.querySelectorAll('button:disabled')).toHaveLength(2);
    http.expectNone(() => true);
  });

  it('blocks a session without the configured grant', async () => {
    session.update(value => ({ ...value!, permissions: [] }));
    await open();
    expect(page.textContent).toContain('Access denied');
    http.expectNone(() => true);
  });

  it('loads pages and filters, and displays only the permitted fields from the detail response', async () => {
    await open();
    const list = http.expectOne(endpoint + '?page=1&pageSize=20');
    expect(list.request.method).toBe('GET');
    expect(list.request.withCredentials).toBe(true);
    expect(list.request.headers.has('Authorization')).toBe(false);
    expect(page.textContent).toContain('Loading');
    list.flush({ items: [listReport], page: 1, pageSize: 20, totalCount: 21 });
    await render();
    expect(page.textContent).not.toContain('reporter-1');
    expect(page.textContent).not.toContain('Fallen tree');
    page.querySelector<HTMLButtonElement>('tbody button')!.click();
    await render();
    http.expectOne(endpoint + '/' + id).flush(report);
    await render();
    expect(page.textContent).toContain('reporter-1');
    expect(page.textContent).toContain('Fallen tree');
    expect(page.textContent).toContain('Available');
    expect(page.textContent).not.toContain('private-object-key');
    page.querySelector<HTMLButtonElement>('nav button:last-child')!.click();
    await render();
    http.expectOne(endpoint + '?page=2&pageSize=20').flush({ items: [], page: 2, pageSize: 20, totalCount: 0 });
    await render();
    expect(page.textContent).toContain('No hazard reports');
    expect(page.textContent).not.toContain('Fallen tree');
    const select = page.querySelector('select')!;
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    await render();
    http.expectOne(endpoint + '?page=1&pageSize=20&status=2').flush(
      { items: [], page: 1, pageSize: 20, totalCount: 0 },
    );
  });

  for (const [status, message] of [
    [401, 'Sign in again'], [403, 'Access denied'], [503, 'Hazard service unavailable'],
    [500, 'could not be loaded'], [0, 'could not be reached'],
  ] as const) {
    it('displays the state for HTTP ' + status, async () => {
      await open();
      const request = http.expectOne({ method: 'GET', url: endpoint + '?page=1&pageSize=20' });
      if (status === 0) request.error(new ProgressEvent('error'));
      else request.flush(null, { status, statusText: 'Failure' });
      await render();
      expect(page.textContent).toContain(message);
    });
  }

  it('rejects malformed rows', async () => {
    await open();
    http.expectOne(endpoint + '?page=1&pageSize=20').flush({
      items: [{ ...listReport, status: 999 }], page: 1, pageSize: 20, totalCount: 1,
    });
    await render();
    expect(page.textContent).toContain('could not be loaded');
    expect(page.querySelector('tbody')).toBeNull();
  });

  it('refreshes the list and selected detail and clears both on session loss', async () => {
    await open();
    const pageUrl = endpoint + '?page=1&pageSize=20';
    const payload = { items: [listReport], page: 1, pageSize: 20, totalCount: 1 };
    http.expectOne({ method: 'GET', url: pageUrl }).flush(payload);
    await render();
    page.querySelector<HTMLButtonElement>('tbody button')!.click();
    await render();
    http.expectOne({ method: 'GET', url: endpoint + '/' + id }).flush(report);
    await render();
    [...page.querySelectorAll('button')].find(button => button.textContent === 'Refresh reports')!.click();
    await render();
    http.expectOne({ method: 'GET', url: pageUrl }).flush(payload);
    http.expectOne({ method: 'GET', url: endpoint + '/' + id }).error(new ProgressEvent('error'));
    await render();
    expect(page.textContent).toContain('could not be reached');
    expect(page.textContent).not.toContain('Fallen tree');
    session.set(null);
    await render();
    expect(page.querySelector('tbody')).toBeNull();
    expect(page.textContent).toContain('Sign in again');
  });

  it.each([
    [401, 'Sign in again'], [403, 'Access denied'], [404, 'record was not found'],
    [503, 'Hazard service unavailable'],
  ])('shows hazard detail HTTP %s without displaying a record', async (status, message) => {
    await open();
    http.expectOne({ method: 'GET', url: endpoint + '?page=1&pageSize=20' }).flush(
      { items: [listReport], page: 1, pageSize: 20, totalCount: 1 },
    );
    await render();
    page.querySelector<HTMLButtonElement>('tbody button')!.click();
    await render();
    const panel = page.querySelector('[aria-labelledby="hazards-details-title"]')!;
    expect(panel.textContent).toContain('Loading');
    http.expectOne({ method: 'GET', url: endpoint + '/' + id }).flush(null, { status, statusText: 'Failure' });
    await render();
    expect(panel.textContent).toContain(message);
    expect(panel.querySelector('dl')).toBeNull();
  });
});
