import { signal } from '@angular/core';
import { AdminBrowserAuthService } from '../../core/auth/admin-browser-auth.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { AdminNotificationsApiService } from './data-access/admin-notifications-api.service';
import { NotificationJobReceipt } from './models/notification-actions';
import { NotificationsPage } from './notifications.page';

describe('Notifications Management page', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  function render(): { fixture: ComponentFixture<NotificationsPage>; page: HTMLElement } {
    const fixture = TestBed.createComponent(NotificationsPage);
    fixture.detectChanges();
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }

  it('renders the established page heading, description, and announced unavailable status', () => {
    const { page } = render();

    expect(page.querySelector('h2')?.textContent?.trim()).toBe('Notification Management');
    expect(page.textContent).toContain('Preview authorized audiences, schedule notifications in UTC, and monitor delivery status.');
    expect(page.querySelector('#notifications-availability')?.textContent).toContain(
      'Audience preview, scheduling, and cancellation are unavailable here.',
    );
    expect(page.querySelector('[role="status"]')?.textContent).toContain('Audience preview, scheduling, and cancellation are unavailable here.');
  });

  it('shows overview cards without recipient, schedule, or delivery counts', () => {
    const { page } = render();

    expect(Array.from(page.querySelectorAll('.overview-card h4')).map((heading) => heading.textContent?.trim())).toEqual([
      'Audience Preview',
      'Scheduled Notifications',
      'Delivery Monitoring',
    ]);
    expect(page.querySelector('.overview')?.textContent).toContain('Unavailable');
    expect(page.querySelector('.overview')?.textContent).not.toMatch(/\b\d+\s*(recipients?|notifications?|jobs?)\b/i);
  });

  it('provides accessible audience preview controls and keeps them disabled', () => {
    const { page } = render();

    expect(page.querySelector('label[for="notification-template"]')?.textContent).toContain('Notification template');
    expect(page.querySelector('label[for="notification-audience-role"]')?.textContent).toContain('Audience role');
    expect(page.querySelector('label[for="notification-audience-district"]')?.textContent).toContain('District targeting');
    expect(page.querySelector('#preview-result-status')?.textContent).toContain('receipt ID');
    expect(page.querySelector('#preview-result-status')?.textContent).toContain('recipient count');
    expect(page.querySelector('#content-preview-title')?.textContent).toContain('Notification content preview');
    expect(page.querySelector('button')?.textContent?.trim()).toBe('Preview Audience');
    expect(page.querySelector('button')?.disabled).toBe(true);
  });

  it('presents UTC scheduling, receipt and explicit confirmation requirements with disabled inputs', () => {
    const { page } = render();

    expect(page.querySelector('#notification-scheduling-title')?.textContent).toContain('UTC Scheduling');
    expect(page.querySelector('label[for="schedule-at-utc"]')?.textContent).toContain('(UTC)');
    expect(page.querySelector('label[for="schedule-audience"]')?.textContent).toContain('Audience targeting');
    expect(page.querySelector('label[for="schedule-preview-receipt"]')?.textContent).toContain('Preview receipt');
    expect(page.querySelector('label[for="schedule-confirm-bulk"]')?.textContent).toContain('Explicitly confirm bulk scheduling');
    expect(page.querySelector('#scheduling-explanation')?.textContent).toContain('unexpired preview receipt');
    expect(page.querySelector('#scheduling-explanation')?.textContent).toContain('explicit confirmation');
    expect(page.querySelector('#schedule-confirm-bulk')).toBeTruthy();
    expect((page.querySelector('#schedule-confirm-bulk') as HTMLInputElement).checked).toBe(false);
    expect(page.querySelector('button[aria-describedby="scheduling-explanation"]')?.textContent?.trim()).toBe('Schedule Notification');
    expect((page.querySelector('button[aria-describedby="scheduling-explanation"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows unavailable history in preview mode', () => {
    const { page } = render();

    expect(page.querySelector('#schedule-details-title')?.closest('section')?.textContent)
      .toContain('Select a job from schedule history.');
    expect(page.querySelector('#schedule-history-status')?.textContent)
      .toContain('Notification history is unavailable.');
  });

  it('keeps cancellation inputs and action disabled, with job scope and caller identifiers explained', () => {
    const { page } = render();
    const cancellation = page.querySelector('#schedule-cancellation-title')?.closest('section');

    expect(cancellation?.querySelector('label[for="cancel-job-id"]')?.textContent).toContain('Target Job ID');
    expect(cancellation?.querySelector('label[for="cancel-revision"]')?.textContent).toContain('Revision');
    expect(cancellation?.querySelector('label[for="cancel-operation-id"]')?.textContent).toContain('Operation ID');
    expect(cancellation?.textContent).toContain('specific job');
    const button = cancellation?.querySelector('button');
    expect(button?.textContent?.trim()).toBe('Cancel Scheduled Notification');
    expect(button?.disabled).toBe(true);
  });

  it('renders the summary selection prompt before an authorized job is selected', () => {
    const { page } = render();
    const delivery = page.querySelector('#delivery-summary-title')?.closest('section');

    expect(delivery?.textContent).toContain('Select a job to view delivery totals.');
    expect(delivery?.querySelector('dl')).toBeNull();
  });

  it.each([
    [403, 'Access denied.'],
    [500, 'Notification data could not be loaded.'],
    [503, 'Notification history is unavailable.'],
  ])('renders an authorized route loading state and handles HTTP %s', async (status, message) => {
    const read = new Subject<readonly NotificationJobReceipt[]>();
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { parent: { routeConfig: { path: 'admin' } } } },
      { provide: AdminNotificationsApiService, useValue: { listHistory: () => read } },
      { provide: AdminBrowserAuthService, useValue: { session: signal({
        userId: 'admin', expiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
        permissions: ['notifications.summary.read'],
      }) } },
    ] });
    const { fixture, page } = render();
    expect(page.querySelector('#schedule-history-status')?.textContent).toContain('Loading');
    await fixture.whenStable();
    read.error(new ApiError(status, 'Test response'));
    fixture.detectChanges();
    expect(page.querySelector('#schedule-history-status')?.textContent).toContain(message);
  });

  it('shows an empty history only after the protected read returns an empty list', async () => {
    const read = new Subject<readonly NotificationJobReceipt[]>();
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { parent: { routeConfig: { path: 'admin' } } } },
      { provide: AdminNotificationsApiService, useValue: { listHistory: () => read } },
      { provide: AdminBrowserAuthService, useValue: { session: signal({
        userId: 'admin', expiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
        permissions: ['notifications.summary.read'],
      }) } },
    ] });
    const { fixture, page } = render();
    await fixture.whenStable();
    read.next([]);
    fixture.detectChanges();
    expect(page.textContent).toContain('No notification schedules were returned.');
  });

  it('contains no fabricated job, recipient, receipt, timestamp, or delivery data', () => {
    const { page } = render();
    const unavailableValues = Array.from(page.querySelectorAll('dd'));

    expect(unavailableValues.length).toBeGreaterThan(0);
    expect(unavailableValues.every((value) => value.textContent?.trim() === 'Unavailable')).toBe(true);
    expect(page.querySelectorAll('tbody tr')).toHaveLength(0);
    expect(page.textContent).not.toMatch(/\b\d+\s*(recipients?|delivered|queued|failed|notifications?|jobs?)\b/i);
    expect(page.textContent).not.toMatch(/\b(?:19|20)\d{2}-\d{2}-\d{2}\b/);
  });

  it('keeps every operational input and button disabled and makes no HTTP request on initial render', () => {
    const { page } = render();
    const controls = Array.from(page.querySelectorAll('input, select, button'));

    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      expect(control.matches(':disabled')).toBe(true);
    }
    const http = TestBed.inject(HttpTestingController);
    http.expectNone(() => true);
  });

  it('uses a responsive section layout and semantic headings, descriptions, and status announcements', () => {
    const { page } = render();

    expect(page.querySelectorAll('main')).toHaveLength(0);
    expect(page.querySelectorAll('section[aria-labelledby]').length).toBeGreaterThanOrEqual(6);
    expect(page.querySelectorAll('h2')).toHaveLength(1);
    expect(page.querySelectorAll('h3').length).toBeGreaterThanOrEqual(5);
    expect(page.querySelectorAll('[role="status"]').length).toBeGreaterThanOrEqual(3);
  });
});
