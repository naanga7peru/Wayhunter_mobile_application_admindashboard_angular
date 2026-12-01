import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AdminBrowserAuthService, AdminBrowserSession } from '../../core/auth/admin-browser-auth.service';
import { GroupTripsPage } from './group-trips.page';

it('only reads the selected safety target and clears protected data on revocation', async () => {
  const tripPlanId = '8ce13a60-38f1-45cc-96cb-d70ade55c2c3';
  const sessionId = '1ca6b039-23c4-4e9e-93b7-7c26c44034de';
  const session = signal<AdminBrowserSession | null>({
    userId: 'fixture-admin',
    permissions: ['group-trips.safety.read'],
    expiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
  });
  TestBed.configureTestingModule({ providers: [
    provideHttpClient(), provideHttpClientTesting(),
    { provide: ActivatedRoute, useValue: { parent: { routeConfig: { path: 'admin' } } } },
    { provide: AdminBrowserAuthService, useValue: { session } },
  ] });

  const fixture = TestBed.createComponent(GroupTripsPage);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/admin/safety/sessions?page=1').flush({
    items: [{ tripPlanId, sessionId }], hasNext: false,
  });
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  const region = page.querySelector<HTMLElement>('[aria-label="Authorized group trip safety sessions"]')!;
  expect(region.tabIndex).toBe(0);
  expect(region.querySelector('ul')).toBeNull();
  expect(region.querySelectorAll('tbody tr')).toHaveLength(1);
  const open = region.querySelector<HTMLButtonElement>('button')!;
  expect(open.textContent?.trim()).toBe('View details');
  expect(open.getAttribute('aria-label')).toContain(sessionId);
  expect(open.getAttribute('aria-label')).toContain(tripPlanId);
  open.click();
  http.expectOne(`/api/admin/safety/trips/${tripPlanId}/sessions/${sessionId}`).flush({
    target: { tripPlanId, sessionId }, tripStatus: 0, sessionStatus: 1,
    startedAtUtc: '2027-01-01T08:00:00Z', activeParticipantCount: 0,
  });
  await fixture.whenStable();
  expect(page.querySelector('dl')?.textContent).toContain('Active');
  expect(page.querySelector('dl')?.textContent).toContain('Active trip members0');
  expect(page.querySelector('dl')?.textContent).toContain('Started (UTC)');

  session.update(current => current && { ...current, permissions: [] });
  await fixture.whenStable();
  expect(page.textContent).not.toContain(sessionId);
  expect(page.querySelector('dl')).toBeNull();
  expect(page.textContent).toContain('Access denied');
  http.verify();
});

describe('Group Trip Management', () => {
  let page: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(GroupTripsPage);
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('announces unavailable access and shows overview labels without counts', () => {
    expect(page.querySelector('h2')?.textContent).toBe('Group Trip Management');
    expect(page.querySelector('header p')?.textContent).toContain('Monitor group trips');
    expect(page.querySelector('header')?.textContent).toContain('Live integration unavailable');
    const notice = page.querySelector('#group-trips-availability[role="status"]')?.textContent;
    expect(notice).toContain('Group trip listing unavailable');
    expect(notice).not.toContain('contains no trips');
    expect(Array.from(page.querySelectorAll('.stages li'), (item) => item.textContent?.trim())).toEqual([
      'Group Trips', 'Membership', 'Safety Sessions',
    ]);
  });

  it('labels disabled filters and prevents submission', () => {
    const form = page.querySelector('form')!;
    expect(form.getAttribute('aria-describedby')).toBe('group-trips-availability');
    expect(form.querySelector('label[for="group-trips-query"]')?.textContent).toBe('Group trip reference');
    expect(form.querySelector('label[for="group-trips-status"]')?.textContent).toBe('Group trip status');
    expect(form.querySelector('#group-trips-query:disabled')).not.toBeNull();
    expect(form.querySelector('#group-trips-status:disabled')).not.toBeNull();
    expect(form.querySelector('button[type="submit"]:disabled')).not.toBeNull();
    expect(form.dispatchEvent(new Event('submit', { cancelable: true }))).toBe(false);
  });

  it('provides semantic directory headers in a focusable scroll region without group records', () => {
    const panels = page.querySelectorAll('.review-grid > section');
    expect(Array.from(panels, (panel) => panel.getAttribute('aria-labelledby'))).toEqual([
      'group-trips-list', 'group-trip-details',
    ]);
    const table = panels[0].querySelector('[role="region"][aria-label="Group trips table"][tabindex="0"] table')!;
    expect(table.getAttribute('aria-describedby')).toBe('group-trips-availability');
    expect(Array.from(table.querySelectorAll('th[scope="col"]'), (cell) => cell.textContent)).toEqual([
      'Group trip reference', 'Trip status', 'Organizer', 'Membership', 'Safety session availability', 'Details',
    ]);
    expect(table.querySelectorAll('tbody tr')).toHaveLength(0);
  });

  it('shows group details and explains consent without rendering personal or trip data', () => {
    expect(page.querySelector('#group-trip-details')?.textContent).toBe('Group trip details');
    const details = page.querySelector('section[aria-labelledby="group-trip-details"]')!;
    expect(Array.from(details.querySelectorAll('h4'), (heading) => heading.textContent)).toEqual([
      'Group trip overview', 'Organizer information', 'Membership overview', 'Member participation details',
      'Invitation history', 'Trip status and timing', 'Group activity history', 'Safety session information',
    ]);
    expect(details.textContent).toContain('Organizer information is unavailable');
    expect(details.textContent).toContain('GPS sharing requires separate member consent');
    expect(details.querySelector('img, video, canvas, iframe, time, table')).toBeNull();
  });

  it('lists unavailable safety summary fields and keeps the action disabled without requests', () => {
    const summary = page.querySelector('section[aria-labelledby="group-safety-title"]')!;
    expect(summary.querySelector('#group-safety-status')?.textContent).toContain(
      'scoped Admin grant for the specific trip and session',
    );
    expect(Array.from(summary.querySelectorAll('li'), (item) => item.textContent)).toEqual([
      'Trip status', 'Safety session status', 'Aggregate participant information',
      'Hazard summary', 'Separation summary', 'Check-in summary',
    ]);
    const button = summary.querySelector<HTMLButtonElement>('button[aria-describedby="group-safety-status"]')!;
    expect(button.textContent).toBe('View safety summary');
    expect(button.disabled).toBe(true);
    button.click();
    expect(page.querySelectorAll('input:enabled, select:enabled, button:enabled')).toHaveLength(0);
    TestBed.inject(HttpTestingController).expectNone(() => true);
  });
});
