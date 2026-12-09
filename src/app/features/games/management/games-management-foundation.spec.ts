import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdminBrowserAuthService, AdminBrowserSession } from '../../../core/auth/admin-browser-auth.service';
import { GamesManagementFoundation } from './games-management-foundation';

describe('ADM-10 Games Management inventory', () => {
  let element: HTMLElement;
  let session: WritableSignal<AdminBrowserSession | null>;

  beforeEach(() => {
    history.replaceState(null, '', '#adm10-game-inventory');
    session = signal<AdminBrowserSession | null>(null);
    TestBed.configureTestingModule({
      imports: [GamesManagementFoundation],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: AdminBrowserAuthService, useValue: { session } }],
    });
    const fixture = TestBed.createComponent(GamesManagementFoundation);
    fixture.detectChanges();
    element = fixture.nativeElement;
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('preserves the six section navigation and Partial Backend Integration badge', () => {
    const labels = Array.from(element.querySelectorAll('.games-navigation a'), a => a.textContent?.trim());
    expect(labels).toContain('Game Inventory & Details');
    expect(labels).toContain('Anti-Cheat Review');
    expect(element.querySelector('wh-status-badge')?.textContent).toContain('Partial backend integration');
  });

  it('shows permission denied without sending an inventory request', () => {
    expect(element.querySelector('wh-game-inventory [role="alert"]')?.textContent).toContain('Permission required');
    TestBed.inject(HttpTestingController).expectNone('/api/admin/games/inventory?page=1&pageSize=20');
  });

  it('loads inventory only with a valid scoped session', () => {
    session.set({ userId: 'admin', expiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
      permissions: ['games.inventory.read'] });
    const refresh = element.querySelector<HTMLButtonElement>('wh-game-inventory .gold-button')!;
    refresh.click();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/admin/games/inventory?page=1&pageSize=20');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ page: 1, pageSize: 20, total: 0, totalSearch: 0, statusCounts: [], items: [] });
  });
});
