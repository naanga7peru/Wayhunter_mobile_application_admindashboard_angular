import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, Injector, isDevMode, PendingTasks, signal, untracked } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AdminBrowserAuthService } from '../../core/auth/admin-browser-auth.service';
import { AdminReadBlockedError } from '../../core/http/api-client.service';
import { ApiError } from '../../core/http/api-error';
import { UiButton } from '../../shared/ui/button';
import { UiCard } from '../../shared/ui/card';
import { UiSearchInput } from '../../shared/ui/search-input';
import { UiEmptyState, UiErrorState, UiLoadingState } from '../../shared/ui/states';
import { UiStatusBadge } from '../../shared/ui/status-badge';
import { GAME_CREATION_QUEUE_SOURCE, GameAdminQueueItemDto } from './game-creation-queue';
import { AdminGamesQueueApiService } from './data-access/admin-games-queue-api.service';
import { GamesManagementFoundation } from './management/games-management-foundation';

type QueueState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; retry: boolean }
  | { kind: 'ready'; items: readonly GameAdminQueueItemDto[]; hasNext: boolean };

@Component({
  standalone: true,
  selector: 'wayhunter-games-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, GamesManagementFoundation, UiButton, UiCard, UiSearchInput, UiEmptyState, UiErrorState, UiLoadingState, UiStatusBadge],
  templateUrl: './games.page.html',
  styleUrl: './games.page.scss',
})
export class GamesPage {
  protected readonly creationSection = {
    id: 'adm10-creation-review',
    heading: 'Game Creation Review Queue',
  };
  private readonly source = inject(GAME_CREATION_QUEUE_SOURCE);
  private readonly injector = inject(Injector);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly workspace = inject(ActivatedRoute).parent?.routeConfig?.path;
  protected readonly demoPreview = isDevMode() && this.workspace === 'preview';
  protected readonly live = this.workspace === 'admin';
  protected readonly state = signal<QueueState>({ kind: 'loading' });
  private readonly auth = this.live ? inject(AdminBrowserAuthService) : null;
  private readonly queueActor = computed(() => {
    const session = this.auth?.session();
    return session?.permissions.includes('games.creation-queue.read') ? session.userId : null;
  });
  private creatorPictureRevision = 0;

  protected readonly creatorPictures = signal<
    Record<string, {
      status: 'loading' | 'ready' | 'error';
      url?: string;
    }>
  >({});

  protected readonly search = signal('');
  private appliedSearch = '';
  private loadRevision = 0;
  protected readonly page = signal(0);
  protected readonly pageSize = 20;
  private permissionRefreshAttempted = false;
  private readonly selectedId = signal<string | null>(null);
  private detailsTrigger?: HTMLButtonElement;
  private decisionTrigger?: HTMLButtonElement;
  protected readonly decision = signal<'approve' | 'reject' | null>(null);
  protected readonly reason = signal('');
  protected readonly reasonChecked = signal(false);
  protected readonly acting = signal(false);
  protected readonly actionMessage = signal('');
  protected readonly reasonLimit = 1000;
  // Match .NET string.Trim() whitespace and UTF-16 length.
  protected readonly reasonLength = computed(() =>
    this.reason().replace(/^\p{White_Space}+|\p{White_Space}+$/gu, '').length,
  );
  protected readonly reasonError = computed(() => {
    if (this.reasonLength() === 0) return 'Enter a rejection reason.';
    if (this.reasonLength() > this.reasonLimit) return 'Use 1,000 characters or fewer after trimming.';
    return '';
  });

  protected readonly pendingStatus = 'Pending review';
  protected readonly filtered = computed(() => {
    const state = this.state();
    if (state.kind !== 'ready') return [];
    const query = this.search().trim().toLowerCase();
    return state.items.filter(item =>
      [item.gameTitle, item.creatorNameSnapshot, item.creatorUserId].some(value =>
        value.toLowerCase().includes(query),
      ),
    );
  });
  protected readonly selected = computed(() =>
    this.filtered().find(item => item.gameId === this.selectedId()),
  );

  constructor() {
    if (!this.live) return;
    effect(() => {
      const actor = this.queueActor();
      untracked(() => {
        this.clearCreatorPictures();
        this.selectedId.set(null);
        if (actor) {
          this.changePage(0);
        } else {
          const session = this.auth?.session();
          if (session && !this.permissionRefreshAttempted) {
            this.permissionRefreshAttempted = true;
            void this.auth?.verify();
            return;
          }
          this.loadRevision++;
          this.state.set({ kind: 'error', retry: false, message: 'Your session does not have access to game submissions.' });
        }
      });
    });
  }
  ngOnInit(): void {
    if (this.demoPreview) this.load();
  }

  protected load(): void {
    this.clearCreatorPictures();
    if (!this.demoPreview && !this.live) return;
    const revision = ++this.loadRevision;
    this.state.set({ kind: 'loading' });
    this.pendingTasks.run(async () => {
      try {
        const result = this.demoPreview
          ? { items: await this.source(), hasNext: false }
          : await firstValueFrom(this.injector.get(AdminGamesQueueApiService)
              .listBrowser(this.page() + 1, this.pageSize, this.appliedSearch));
        if (revision === this.loadRevision) this.state.set({ kind: 'ready', ...result });
      } catch (error) {
        if (revision !== this.loadRevision) return;
        const denied = error instanceof AdminReadBlockedError ||
          (error instanceof ApiError && [401, 403].includes(error.status));
        const unavailable = error instanceof ApiError && error.status === 503;
        this.state.set({
          kind: 'error',
          retry: !denied,
          message: this.demoPreview ? 'Sample submissions could not be loaded.'
            : denied ? 'Your session does not have access to game submissions.'
            : unavailable ? 'The pending game creation queue is temporarily unavailable.'
            : 'Pending game submissions could not be loaded.',
        });
      }
    });
  }

  protected updateSearch(value: string): void {
    this.clearCreatorPictures();
    if (this.live) this.selectedId.set(null);
    this.search.set(value);
    if (this.live) return;
    if (!this.selected()) {
      this.selectedId.set(null);
      this.detailsTrigger = undefined;
      this.resetDecision();
    }
  }

  protected changePage(page: number): void {
    this.selectedId.set(null);
    this.detailsTrigger = undefined;
    this.page.set(page);
    this.load();
  }

  protected applySearch(): void {
    this.appliedSearch = this.search().trim();
    this.changePage(0);
  }

  protected showDetails(item: GameAdminQueueItemDto, trigger: HTMLButtonElement, heading: HTMLElement): void {
    this.resetDecision();
    this.clearCreatorPictures();
    this.selectedId.set(item.gameId);
    this.coordinateMessage.set('');

    if (this.live) {
      for (const stage of item.stages ?? []) {
        if (stage.photoMediaId) {
          void this.loadCreatorPicture(
            item, stage.stepNumber, stage.photoMediaId,
          );
        }
      }
    }
    this.detailsTrigger = trigger;
    heading.focus();
  }

  private clearCreatorPictures(): void {
    this.creatorPictureRevision++;
    this.creatorPictures.set({});
  }

  protected async loadCreatorPicture(
    item: GameAdminQueueItemDto,
    stepNumber: number,
    mediaId: string,
  ): Promise<void> {
    const actor = this.queueActor();

    if (!this.live || !actor ||
        this.selected()?.gameId !== item.gameId) return;

    const revision = this.creatorPictureRevision;
    const key = `${stepNumber}:${mediaId}`;

    this.creatorPictures.update(current => ({
      ...current,
      [key]: { status: 'loading' },
    }));

    const isCurrent = () =>
      revision === this.creatorPictureRevision &&
      this.queueActor() === actor &&
      this.selected()?.gameId === item.gameId;

    try {
      const result = await firstValueFrom(
        this.injector.get(AdminGamesQueueApiService)
          .getCreatorPictureMediaBrowser(
            item.gameId, stepNumber, mediaId,
          ),
      );

      if (!isCurrent()) return;

      const url = new URL(result.url);

      if (url.protocol !== 'https:' ||
          url.hostname !== 'api.cloudinary.com' ||
          !url.pathname.endsWith('/image/download') ||
          Date.parse(result.expiresAtUtc) <= Date.now() ||
          !Number.isFinite(Date.parse(result.expiresAtUtc))) {
        throw new Error('Invalid private picture URL.');
      }

      this.creatorPictures.update(current => ({
        ...current,
        [key]: {
          status: 'ready',
          url: result.url,
        },
      }));
    } catch {
      if (!isCurrent()) return;

      this.creatorPictures.update(current => ({
        ...current,
        [key]: { status: 'error' },
      }));
    }
  }

  protected creatorPictureFailed(
    stepNumber: number,
    mediaId: string,
    failedUrl: string,
  ): void {
    const key = `${stepNumber}:${mediaId}`;

    if (this.creatorPictures()[key]?.url !== failedUrl) return;

    this.creatorPictures.update(current => ({
      ...current,
      [key]: { status: 'error' },
    }));
  }

  protected coordinates(item: GameAdminQueueItemDto): { latitude: number; longitude: number } | null {
    const latitude = item.latitude;
    const longitude = item.longitude;

    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) {
      return null;
    }

    return { latitude, longitude };
  }

  protected readonly coordinateMessage = signal('');

  protected async copyCoordinates(item: GameAdminQueueItemDto): Promise<void> {
    const location = this.coordinates(item);
    const actor = this.queueActor();

    if (!this.live || !actor ||
        this.selected()?.gameId !== item.gameId || !location) return;

    this.coordinateMessage.set('');

    const isCurrent = () =>
      this.queueActor() === actor &&
      this.selected()?.gameId === item.gameId;

    try {
      await navigator.clipboard.writeText(
        `${location.latitude}, ${location.longitude}`
      );

      if (isCurrent()) {
        this.coordinateMessage.set('Coordinates copied successfully.');
      }
    } catch {
      if (isCurrent()) {
        this.coordinateMessage.set(
          'Copy unavailable. Select and copy the coordinates manually.'
        );
      }
    }
  }

  protected mapLocationUrl(item: GameAdminQueueItemDto): string {
    const location = this.coordinates(item);

    if (!this.live || !this.queueActor() || !location) return '';

    return 'https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent(`${location.latitude},${location.longitude}`);
  }

  protected closeDetails(): void {
    this.clearCreatorPictures();
    this.resetDecision();
    this.selectedId.set(null);
    this.detailsTrigger?.focus();
    this.detailsTrigger = undefined;
  }

  protected openDecision(
    decision: 'approve' | 'reject', event: MouseEvent, heading: HTMLElement,
  ): void {
    this.resetDecision();
    this.decisionTrigger = event.currentTarget as HTMLButtonElement;
    this.decision.set(decision);
    heading.focus();
  }

  protected cancelDecision(): void {
    this.decisionTrigger?.focus();
    this.resetDecision();
  }

  protected handleEscape(event: Event): void {
    if (!this.selected()) return;
    event.preventDefault();
    event.stopPropagation();
    if (this.decision()) this.cancelDecision();
    else this.closeDetails();
  }

  protected checkReason(event: Event, field: HTMLTextAreaElement): void {
    event.preventDefault();
    this.reasonChecked.set(true);
    if (this.reasonError()) field.focus();
  }

  protected async applyCreationDecision(item: GameAdminQueueItemDto): Promise<void> {
    const decision = this.decision();
    const actor = this.auth?.session()?.userId;
    if (!this.live || !decision || !actor || this.acting()) return;
    if (decision === 'reject' && this.reasonError()) {
      this.reasonChecked.set(true);
      return;
    }
    this.acting.set(true);
    this.actionMessage.set('');
    try {
      await firstValueFrom(this.injector.get(AdminGamesQueueApiService)
        .decideCreationBrowser(item.gameId, decision, this.reason().trim()));
      this.actionMessage.set(decision === 'approve'
        ? 'Game approved. The backend will credit 100 Coins once.'
        : 'Game rejected. No Coins will be awarded.');
      this.selectedId.set(null);
      this.resetDecision();
      this.load();
    } catch (error) {
      const denied = error instanceof AdminReadBlockedError ||
        (error instanceof ApiError && [401, 403].includes(error.status));
      this.actionMessage.set(denied
        ? 'Your Admin session does not have permission to decide this game.'
        : 'The Admin decision could not be saved. Refresh and check its status.');
    } finally {
      this.acting.set(false);
    }
  }

  private resetDecision(): void {
    this.decision.set(null);
    this.decisionTrigger = undefined;
    this.reason.set('');
    this.reasonChecked.set(false);
  }
}
