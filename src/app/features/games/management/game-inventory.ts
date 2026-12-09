import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Subscription } from 'rxjs';
import { AdminBrowserAuthService } from '../../../core/auth/admin-browser-auth.service';
import { AdminReadBlockedError } from '../../../core/http/api-client.service';
import {
  GameInventoryApiService, gameInventoryPermission, InventoryDetail, InventoryPage,
} from '../data-access/game-inventory-api.service';

@Component({
  selector: 'wh-game-inventory',
  standalone: true,
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './game-inventory.html',
  styleUrl: './game-inventory.scss',
})
export class GameInventory implements OnInit {
  private readonly api = inject(GameInventoryApiService);
  private readonly auth = inject(AdminBrowserAuthService);
  private listRequest?: Subscription;
  private detailRequest?: Subscription;
  private pictureRequest?: Subscription;
  private sessionIdentity: string | null | undefined;
  private destroyed = false;

  readonly page = signal<InventoryPage | null>(null);
  readonly pageNumber = signal(1);
  readonly searchDraft = signal('');
  readonly search = signal('');
  readonly status = signal('');
  readonly loading = signal(false);
  readonly detailLoading = signal(false);
  readonly pictureLoading = signal(false);
  readonly error = signal('');
  readonly detailError = signal('');
  readonly pictureError = signal('');
  readonly detail = signal<InventoryDetail | null>(null);
  readonly selectedId = signal<string | null>(null);
  readonly pictureUrl = signal<string | null>(null);
  readonly pictureStep = signal<number | null>(null);
  readonly permissionDenied = signal(false);

  readonly statuses = ['Draft', 'PendingApproval', 'Published', 'Rejected', 'Expired', 'Disabled'] as const;

  constructor() {
    effect(() => {
      const session = this.auth.session();
      const identity = session
        ? `${session.userId}|${session.expiresAtUtc}|${session.permissions.join(',')}`
        : null;
      if (this.sessionIdentity !== undefined && identity !== this.sessionIdentity) {
        untracked(() => {
          this.cancelRequests();
          this.clearDetails();
          this.page.set(null);
          this.permissionDenied.set(!session?.permissions.includes(gameInventoryPermission));
        });
        if (session?.permissions.includes(gameInventoryPermission)) {
          queueMicrotask(() => {
            if (!this.destroyed && this.sessionIdentity === identity) this.load();
          });
        }
      }
      this.sessionIdentity = identity;
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.cancelRequests();
      this.clearDetails();
    });
  }

  ngOnInit(): void {
    const session = this.auth.session();

    this.sessionIdentity = session
      ? `${session.userId}|${session.expiresAtUtc}|${session.permissions.join(',')}`
      : null;

    this.load();
  }

  updateSearch(event: Event): void {
    this.searchDraft.set((event.target as HTMLInputElement).value.slice(0, 100));
  }

  applySearch(event: Event): void {
    event.preventDefault();
    this.search.set(this.searchDraft().trim());
    this.pageNumber.set(1);
    this.load();
  }

  updateStatus(event: Event): void {
    this.status.set((event.target as HTMLSelectElement).value);
    this.pageNumber.set(1);
    this.load();
  }

  changePage(next: number): void {
    if (next < 1 || next > Math.ceil((this.page()?.total ?? 0) / 20)) return;
    this.pageNumber.set(next);
    this.load();
  }

  load(): void {
    this.cancelRequests();
    this.clearDetails();
    this.page.set(null);
    this.error.set('');
    const session = this.auth.session();
    if (!session?.permissions.includes(gameInventoryPermission) || Date.parse(session.expiresAtUtc) <= Date.now()) {
      this.permissionDenied.set(true);
      this.loading.set(false);
      return;
    }
    this.permissionDenied.set(false);
    this.loading.set(true);
    const identity = this.sessionIdentity;
    this.listRequest = this.api.list(this.pageNumber(), 20, this.search(), this.status()).subscribe({
      next: result => {
        if (this.sessionIdentity !== identity) return;
        this.page.set(result);
        this.loading.set(false);
      },
      error: failure => {
        if (this.sessionIdentity !== identity) return;
        this.error.set(this.errorText(failure));
        this.permissionDenied.set(this.denied(failure));
        this.loading.set(false);
      },
    });
  }

  selectGame(id: string): void {
    this.detailRequest?.unsubscribe();
    this.clearDetails();
    this.selectedId.set(id);
    this.detailLoading.set(true);
    const identity = this.sessionIdentity;
    this.detailRequest = this.api.detail(id).subscribe({
      next: result => {
        if (this.sessionIdentity !== identity || this.selectedId() !== id) return;
        this.detail.set(result);
        this.detailLoading.set(false);
      },
      error: failure => {
        if (this.sessionIdentity !== identity || this.selectedId() !== id) return;
        this.detailError.set(this.errorText(failure));
        this.detailLoading.set(false);
      },
    });
  }

  closeDetails(): void {
    this.detailRequest?.unsubscribe();
    this.clearDetails();
  }

  viewPicture(step: number, mediaId: string): void {
    const detail = this.detail();
    if (!detail || !detail.stages.some(stage => stage.stepNumber === step &&
        stage.hasVerifiedPicture && stage.pictureMediaId === mediaId)) return;
    this.pictureRequest?.unsubscribe();
    this.revokePicture();
    this.pictureStep.set(step);
    this.pictureError.set('');
    this.pictureLoading.set(true);
    const identity = this.sessionIdentity;
    this.pictureRequest = this.api.picture(detail.id, step, mediaId).subscribe({
      next: blob => {
        if (this.sessionIdentity !== identity || this.detail()?.id !== detail.id || this.pictureStep() !== step) return;
        if (blob.type !== 'image/jpeg' || blob.size < 5 || blob.size > 12 * 1024 * 1024) {
          this.pictureError.set('The server returned invalid picture data.');
        } else {
          this.pictureUrl.set(URL.createObjectURL(blob));
        }
        this.pictureLoading.set(false);
      },
      error: failure => {
        if (this.sessionIdentity !== identity || this.detail()?.id !== detail.id) return;
        this.pictureError.set(this.errorText(failure));
        this.pictureLoading.set(false);
      },
    });
  }

  private denied(error: unknown): boolean {
    return error instanceof AdminReadBlockedError || (error as { status?: number } | null)?.status === 403;
  }

  private errorText(error: unknown): string {
    const status = (error as { status?: number } | null)?.status;
    if (this.denied(error)) return 'Your Admin account needs Game Inventory permission.';
    if (status === 401) return 'Your Admin session has expired. Sign in again.';
    if (status === 404) return 'This game is no longer available.';
    if (status === 503) return 'Game Inventory is temporarily unavailable.';
    if (error instanceof Error && error.message.startsWith('Invalid')) return error.message;
    return 'Could not load game data. Check the connection and retry.';
  }

  private cancelRequests(): void {
    this.listRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
    this.pictureRequest?.unsubscribe();
    this.loading.set(false);
    this.detailLoading.set(false);
    this.pictureLoading.set(false);
  }

  private revokePicture(): void {
    const url = this.pictureUrl();
    if (url) URL.revokeObjectURL(url);
    this.pictureUrl.set(null);
  }

  private clearDetails(): void {
    this.pictureRequest?.unsubscribe();
    this.revokePicture();
    this.detail.set(null);
    this.selectedId.set(null);
    this.detailError.set('');
    this.pictureError.set('');
    this.pictureStep.set(null);
    this.detailLoading.set(false);
    this.pictureLoading.set(false);
  }
}
