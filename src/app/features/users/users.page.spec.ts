import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdminBrowserAuthService, AdminBrowserSession } from '../../core/auth/admin-browser-auth.service';
import { AdminUsersApiService } from './admin-users-api.service';
import { UsersPage } from './users.page';

describe('User Management', () => {
  let page: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('announces unavailable access without claiming the directory is empty or showing counts', () => {
    expect(page.querySelector('h2')?.textContent).toBe('User Management');
    expect(page.querySelector('header p')?.textContent).toContain('Review user accounts');
    expect(page.querySelector('header')?.textContent).toContain('Live integration unavailable');
    const notice = page.querySelector('#user-search-status[role="status"]')?.textContent;
    expect(notice).toContain('Admin user directory unavailable');
    expect(notice).not.toContain('contains no accounts');
    expect(Array.from(page.querySelectorAll('li'), (item) => item.textContent?.trim())).toEqual([
      'Active', 'Suspended',
    ]);
  });

  it('labels the User ID and status controls and prevents search submission', () => {
    const form = page.querySelector('form')!;
    expect(form.getAttribute('aria-describedby')).toBe('user-search-status');
    expect(form.querySelector('label[for="user-search-id"]')?.textContent).toBe('User ID');
    expect(form.querySelector('label[for="user-search-status-filter"]')?.textContent).toBe('Account status');
    expect(form.querySelector('#user-search-id:required:disabled')).not.toBeNull();
    expect(form.querySelector('#user-search-status-filter:disabled')).not.toBeNull();
    expect(form.querySelector('button[type="submit"]:disabled')).not.toBeNull();
    expect(form.dispatchEvent(new Event('submit', { cancelable: true }))).toBe(false);
  });

  it('renders a keyboard-scrollable directory with semantic headers and no user records', () => {
    const table = page.querySelector('[role="region"][aria-label="User directory table"][tabindex="0"] table')!;
    expect(table.getAttribute('aria-describedby')).toBe('user-search-status');
    expect(Array.from(table.querySelectorAll('th[scope="col"]'), (cell) => cell.textContent)).toEqual([
      'User reference', 'Display name', 'Account status', 'Registration date', 'Details',
    ]);
    expect(table.querySelectorAll('tbody tr')).toHaveLength(0);
  });

  it('shows account details sections without displaying profile or audit records', () => {
    const details = page.querySelector('section[aria-labelledby="user-details-title"]')!;
    expect(Array.from(details.querySelectorAll('h4'), (heading) => heading.textContent)).toEqual([
      'Account overview', 'Basic profile information', 'Account status',
      'Activity overview', 'Moderation history', 'Account actions',
    ]);
    expect(details.textContent).toContain('Profile information is unavailable');
    expect(details.textContent).toContain('requires access to protected audit records');
    expect(details.querySelector('img, table, a')).toBeNull();
  });

  it('keeps all moderation actions disabled and never sends a request', () => {
    const group = page.querySelector('[role="group"][aria-describedby="user-actions-status"]')!;
    const actions = Array.from(group.querySelectorAll('button'));
    expect(actions.map((button) => button.textContent?.trim())).toEqual([
      'Issue warning', 'Suspend account', 'Reactivate account',
    ]);
    for (const action of actions) {
      expect(action.disabled).toBe(true);
      action.click();
    }
    expect(page.querySelectorAll('input:enabled, select:enabled, button:enabled')).toHaveLength(0);
    TestBed.inject(HttpTestingController).expectNone(() => true);
  });
});

describe('Authenticated user directory', () => {
  it('uses the moderation permission and refreshes a suspended account', async () => {
    const adminId = 'bce13a60-38f1-45cc-96cb-d70ade55c2c3';
    const targetId = '8ce13a60-38f1-45cc-96cb-d70ade55c2c3';
    const session = signal<AdminBrowserSession>({
      userId: adminId, permissions: ['users.directory.read', 'users.moderation.write'],
      expiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
    });
    let status: 1 | 2 = 1;
    const actions: string[] = [];
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { parent: { routeConfig: { path: 'admin' } } } },
      { provide: AdminBrowserAuthService, useValue: { session } },
      { provide: AdminUsersApiService, useValue: {
        list: () => of({ items: [{ userId: targetId, displayName: 'Test account', status,
          createdAtUtc: '2026-11-28T00:00:00Z' }], hasNext: false }),
        changeStatus: (userId: string, action: string) => {
          actions.push(`${userId}/${action}`);
          status = 2;
          return of({ userId, status });
        },
      } },
    ] });
    const fixture = TestBed.createComponent(UsersPage);
    const page = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    page.querySelector<HTMLButtonElement>('button[aria-label^="View details"]')!.click();
    await fixture.whenStable();
    page.querySelector<HTMLButtonElement>('[aria-label="Account moderation"] button')!.click();
    await fixture.whenStable();
    expect(actions).toEqual([`${targetId}/suspend`]);
    expect(page.querySelector('tbody')?.textContent).toContain('Suspended');
  });

  it('reads successive pages and sends status and exact User ID filters to the API', async () => {
    const userId = '8ce13a60-38f1-45cc-96cb-d70ade55c2c3';
    const session = signal<AdminBrowserSession>({
      userId, permissions: ['users.directory.read'], expiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
    });
    const queries: { page: number; userId: string; status: string }[] = [];
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { parent: { routeConfig: { path: 'admin' } } } },
      { provide: AdminBrowserAuthService, useValue: { session } },
      { provide: AdminUsersApiService, useValue: {
        list: (query: typeof queries[number]) => {
          queries.push(query);
          return of(query.page === 1 && !query.userId ? {
            items: [{ userId, displayName: 'Test account', status: 1, createdAtUtc: '2026-11-28T00:00:00Z' }],
            hasNext: true,
          } : { items: [], hasNext: false });
        },
      } },
    ] });
    const fixture = TestBed.createComponent(UsersPage);
    const page = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    expect(page.querySelector('tbody')?.textContent).toContain('Test account');
    page.querySelector<HTMLButtonElement>('nav button:last-child')!.click();
    await fixture.whenStable();
    expect(queries.at(-1)?.page).toBe(2);
    expect(page.querySelector('#user-search-status')?.textContent).toContain('No accounts match');

    page.querySelector<HTMLInputElement>('#user-search-id')!.value = userId;
    page.querySelector<HTMLSelectElement>('#user-search-status-filter')!.value = '2';
    page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    expect(queries.at(-1)).toEqual({ page: 1, userId, status: '2' });

    session.update(current => ({ ...current, permissions: [] }));
    await fixture.whenStable();
    expect(page.querySelector('#user-search-status')?.textContent).toContain('Access denied');
    expect(page.querySelectorAll('tbody tr')).toHaveLength(0);
  });
});
