import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../../core/http/api-error';
import { UiButton } from '../../../shared/ui/button';
import { UiCard } from '../../../shared/ui/card';
import { UiErrorState, UiLoadingState } from '../../../shared/ui/states';
import { UiStatusBadge } from '../../../shared/ui/status-badge';
import { AdminGamesQueueApiService, GamePendingStageProof } from '../data-access/admin-games-queue-api.service';

@Component({
  selector: 'wh-game-stage-proof-review', standalone: true,
  imports: [DatePipe, UiButton, UiCard, UiErrorState, UiLoadingState, UiStatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <wh-card>
      <div class="header"><div><h3>Pending stage proofs</h3><p>Review live player evidence submitted from the Game app.</p></div>
        <button class="outline" type="button" (click)="load()" [disabled]="loading()">Refresh</button></div>
      @if (loading()) { <wh-loading-state message="Loading stage proofs" /> }
      @if (error()) { <wh-error-state [message]="error()!" retryLabel="Retry" (retry)="load()" /> }
      @if (!loading() && !error() && items().length === 0) { <p class="empty">No pending stage proofs.</p> }
      @for (item of items(); track item.evidenceId) {
        <article>
          <div class="title"><div><h4>{{ item.gameTitle }}</h4><p>Stage {{ item.stepNumber }} · Player {{ item.playerUserId }}</p></div>
            <span class="pending">Pending review</span></div>
          <p>Attempt {{ item.attemptId }} · Submitted {{ item.submittedAtUtc | date:'medium' }}</p>
          @if (mediaUrl(item.evidenceId); as url) { <img [src]="url" alt="Submitted game stage proof" /> }
          @if (mediaError(item.evidenceId); as message) { <p class="error">{{ message }}</p> }
          @if (decisionError(item.evidenceId); as message) { <p class="error" role="alert">{{ message }}</p> }
          @if (confirming() === item.evidenceId) {
            <label>Decision note (required for rejection)
              <textarea rows="2" [value]="reason()" (input)="reason.set($any($event.target).value)"></textarea>
            </label>
            <div class="actions"><button type="button" [disabled]="acting()" (click)="decide(item, 'approve')">Confirm approval</button>
              <button class="outline" type="button" [disabled]="acting() || !reason().trim()" (click)="decide(item, 'reject')">Confirm rejection</button>
              <button class="outline" type="button" [disabled]="acting()" (click)="cancel()">Cancel</button></div>
          } @else {
            <div class="actions"><button type="button" [disabled]="acting()" (click)="confirm(item.evidenceId)">Review decision</button></div>
          }
        </article>
      }
    </wh-card>
  `,
  styles: `
    :host { display:block; min-width:0; }
    .header,.title { display:flex; align-items:center; justify-content:space-between; gap:1rem; }
    .actions { display:flex; align-items:center; justify-content:flex-start; flex-wrap:wrap; gap:.75rem; }
    .actions button { flex:0 0 auto; width:auto; min-width:11rem; min-height:44px; white-space:nowrap; background:#173a6a; color:white; padding:.7rem 1rem; } .actions .outline { background:white; color:#173a6a; border:1px solid #8da3be; } .pending { flex-shrink:0; color:#79500b; background:#fff0cb; padding:.4rem .6rem; border-radius:1rem; }
    h3,h4,p { margin:0 0 .5rem; } article { border-top:1px solid var(--border); padding:1rem 0; }
    article > p { color:var(--muted); overflow-wrap:anywhere; } img { display:block; max-width:min(100%, 32rem); max-height:24rem; object-fit:contain; margin:1rem 0; border-radius:.75rem; }
    textarea { display:block; width:100%; margin:.5rem 0; } .empty { padding:1rem; } .error { color:var(--danger); }
  `,
})
export class GameStageProofReview {
  private readonly api = inject(AdminGamesQueueApiService);
  readonly items = signal<readonly GamePendingStageProof[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly confirming = signal<string | null>(null);
  readonly acting = signal(false);
  readonly reason = signal('');
  readonly mediaUrls = signal<Record<string, string>>({});
  readonly mediaRequested = signal<Record<string, boolean>>({});
  readonly mediaErrors = signal<Record<string, string>>({});
  readonly decisionErrors = signal<Record<string, string>>({});

  ngOnInit(): void { void this.load(); }
  async load(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try {
      const items = await firstValueFrom(this.api.listPendingProofsBrowser());
      this.items.set(items);
      for (const item of items) {
        if (!this.mediaRequested()[item.evidenceId]) {
          this.mediaRequested.update(v => ({ ...v, [item.evidenceId]: true }));
          void this.loadMedia(item.evidenceId);
        }
      }
    }
    catch (e) { this.error.set(this.message(e, 'Pending stage proofs could not be loaded.')); }
    finally { this.loading.set(false); }
  }
  mediaUrl(id: string): string | undefined {
    return this.mediaUrls()[id];
  }
  mediaError(id: string): string | undefined { return this.mediaErrors()[id]; }
  decisionError(id: string): string | undefined { return this.decisionErrors()[id]; }
  confirm(id: string): void { this.reason.set(''); this.confirming.set(id); }
  cancel(): void { this.confirming.set(null); this.reason.set(''); }
  async decide(item: GamePendingStageProof, decision: 'approve' | 'reject'): Promise<void> {
    if (decision === 'reject' && !this.reason().trim()) return;
    this.acting.set(true);
    try { await firstValueFrom(this.api.decideStageProofBrowser(item.evidenceId, decision, this.reason().trim()));
      this.cancel(); await this.load(); }
    catch (e) { this.decisionErrors.update(v => ({ ...v, [item.evidenceId]: this.message(e, 'The decision was not saved. Refresh and try again.') })); }
    finally { this.acting.set(false); }
  }
  private async loadMedia(id: string): Promise<void> {
    try { const result = await firstValueFrom(this.api.getStageProofMediaBrowser(id)); this.mediaUrls.update(v => ({ ...v, [id]: result.url })); }
    catch (e) { this.mediaErrors.update(v => ({ ...v, [id]: this.message(e, 'Private proof media could not be opened.') })); }
  }
  private message(error: unknown, fallback: string): string {
    if (error instanceof ApiError && error.status === 403) return 'Your Admin session does not have permission to review Game proofs.';
    if (error instanceof ApiError && error.status === 401) return 'Your Admin session expired. Sign in again.';
    if (error instanceof ApiError && error.status === 503) return 'Game proof service is unavailable. Try again shortly.';
    return fallback;
  }
}
