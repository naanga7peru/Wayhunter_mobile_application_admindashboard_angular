import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, Injector, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom, map, of, switchMap } from 'rxjs';
import { AdminBrowserAuthService } from '../../core/auth/admin-browser-auth.service';
import { adminReadState } from '../../core/http/admin-read-state';
import { isApiGuid } from '../../core/http/is-api-guid';
import { UiCard } from '../../shared/ui/card';
import { AdminUserEntry, AdminUserQuery, AdminUsersApiService } from './admin-users-api.service';

const directoryMessages = {
  unavailable: 'Admin user directory unavailable. Authorized access and a verified directory service are required.',
  loading: 'Loading the user directory…',
  empty: 'The user directory contains no accounts.',
  error: 'The user directory could not be loaded.',
  denied: 'Access denied. Your session cannot read the user directory.',
  ready: 'User directory results.',
  'no-results': 'No accounts match the current search and filters.',
} as const;

@Component({
  standalone: true,
  imports: [DatePipe, UiCard],
  selector: 'wayhunter-users-page',
  templateUrl: './users.page.html',
  styleUrl: './users.page.scss',
})
export class UsersPage {
  protected readonly accountStatuses = ['Active', 'Suspended'];
  protected readonly statusLabels = ['Pending verification', 'Active', 'Suspended', 'Deletion requested'];
  private readonly injector = inject(Injector);
  protected readonly live = inject(ActivatedRoute).parent?.routeConfig?.path === 'admin';
  private readonly auth = this.live ? inject(AdminBrowserAuthService) : null;
  private readonly directoryActor = computed(() => {
    const session = this.auth?.session();
    return session?.permissions.includes('users.directory.read') ? session.userId : null;
  });
  protected readonly query = signal<AdminUserQuery>({ page: 1, userId: '', status: '' });
  protected readonly selectedId = signal<string | null>(null);
  protected readonly invalidId = signal(false);
  protected readonly moderating = signal(false);
  protected readonly moderationError = signal('');
  protected readonly canModerate = computed(() =>
    this.auth?.session()?.permissions.includes('users.moderation.write') === true);
  private readonly request = computed(() => {
    const actor = this.directoryActor();
    return actor ? { actor, query: this.query() } : null;
  });
  private readonly loaded = toSignal(
    this.live
      ? toObservable(this.request).pipe(
        switchMap(request => request
          ? adminReadState(this.injector.get(AdminUsersApiService).list(request.query)).pipe(
            map(state => ({ request, state })))
          : of(null)))
      : of(null),
  );
  protected readonly result = computed(() => {
    if (!this.live) return { kind: 'unavailable' } as const;
    const request = this.request();
    if (!request) return { kind: 'denied' } as const;
    const loaded = this.loaded();
    return loaded?.request === request ? loaded.state : { kind: 'loading' } as const;
  });
  protected readonly selected = computed<AdminUserEntry | undefined>(() => {
    const result = this.result();
    return this.directoryActor() && result.kind === 'ready'
      ? result.data.items.find(row => row.userId === this.selectedId())
      : undefined;
  });
  protected readonly directoryState = computed<keyof typeof directoryMessages>(() => {
    const result = this.result();
    if (result.kind !== 'ready') return result.kind;
    if (result.data.items.length) return 'ready';
    const { userId, status, page } = this.query();
    return userId || status || page > 1 ? 'no-results' : 'empty';
  });
  protected readonly directoryMessages = directoryMessages;

  constructor() {
    effect(() => {
      this.directoryActor();
      this.selectedId.set(null);
    });
  }

  protected search(userId: string, status: string): void {
    const id = userId.trim();
    this.invalidId.set(Boolean(id && !isApiGuid(id)));
    if (this.invalidId()) return;
    this.selectedId.set(null);
    this.query.set({ page: 1, userId: id, status });
  }

  protected goTo(page: number): void {
    this.selectedId.set(null);
    this.query.update(query => ({ ...query, page }));
  }

  protected async moderate(account: AdminUserEntry, action: 'suspend' | 'reactivate'): Promise<void> {
    if (!this.canModerate() || this.moderating() || account.userId === this.auth?.session()?.userId ||
        account.status !== (action === 'suspend' ? 1 : 2)) return;
    this.moderating.set(true);
    this.moderationError.set('');
    try {
      await firstValueFrom(this.injector.get(AdminUsersApiService).changeStatus(account.userId, action));
      this.selectedId.set(null);
      this.query.update(query => ({ ...query }));
    } catch {
      this.moderationError.set('Account action failed. Refresh and try again.');
    } finally {
      this.moderating.set(false);
    }
  }
}
