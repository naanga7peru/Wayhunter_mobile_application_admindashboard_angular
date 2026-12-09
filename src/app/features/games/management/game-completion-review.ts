import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../../core/http/api-error';
import { UiButton } from '../../../shared/ui/button';
import { UiCard } from '../../../shared/ui/card';
import { UiErrorState, UiLoadingState } from '../../../shared/ui/states';
import { UiStatusBadge } from '../../../shared/ui/status-badge';
import { AdminGamesQueueApiService, GamePendingCompletion } from '../data-access/admin-games-queue-api.service';

@Component({
  selector: 'wh-game-completion-review', standalone: true,
  imports: [DatePipe, UiButton, UiCard, UiErrorState, UiLoadingState, UiStatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <wh-card>
      <div class="header"><div><h3>Final completion &amp; winner approval</h3><p>Final review awards the one verified winner 100 Coins through the backend reward ledger.</p></div>
        <button class="outline" type="button" (click)="load()" [disabled]="loading()">Refresh</button></div>
      @if (loading()) { <wh-loading-state message="Loading pending completions" /> }
      @if (error()) { <wh-error-state [message]="error()!" retryLabel="Retry" (retry)="load()" /> }
      @if (!loading() && !error() && items().length === 0) { <p class="empty">No pending game completions.</p> }
      @for (item of items(); track item.completionResultId) {
        <article>
          <div class="title"><div><h4>{{ item.gameTitle }}</h4><p>Player {{ item.playerUserId }} · Completed {{ item.completedAtUtc | date:'medium' }}</p></div>
            <span class="pending">Pending winner review</span></div>
          <p>Attempt {{ item.attemptId }} · {{ item.evidence.length }} stage proof(s)</p>
          @for (proof of item.evidence; track proof.evidenceId) {
            <div class="proof"><p>Stage {{ proof.stepNumber }} · {{ proof.submittedAtUtc | date:'medium' }}</p>
              @if (mediaUrl(item.completionResultId, proof.evidenceId); as url) { <img [src]="url" alt="Game completion proof" /> }
              @if (mediaError(item.completionResultId, proof.evidenceId); as message) { <p class="error">{{ message }}</p> }</div>
          }
          @if (decisionError(item.completionResultId); as message) { <p class="error" role="alert">{{ message }}</p> }
          @if (confirming() === item.completionResultId) {
            <label>Decision note (required for rejection)
              <textarea rows="2" [value]="reason()" (input)="reason.set($any($event.target).value)"></textarea>
            </label>
            <div class="actions"><button type="button" [disabled]="acting()" (click)="decide(item, 'approve')">Approve winner · award 100 Coins</button>
              <button class="outline" type="button" [disabled]="acting() || !reason().trim()" (click)="decide(item, 'reject')">Reject completion</button>
              <button class="outline" type="button" [disabled]="acting()" (click)="cancel()">Cancel</button></div>
          } @else {
            <div class="actions"><button type="button" [disabled]="acting()" (click)="confirm(item.completionResultId)">Review winner decision</button></div>
          }
        </article>
      }
    </wh-card>
  `,
  styles: `
    :host { display:block; min-width:0; } .header,.title { display:flex; align-items:center; justify-content:space-between; gap:1rem; } .actions { display:flex; flex-wrap:wrap; gap:.75rem; } .actions button { min-height:44px; padding:.7rem 1rem; background:#173a6a; color:white; } .actions .outline { background:white; color:#173a6a; border:1px solid #8da3be; } .pending { color:#79500b; background:#fff0cb; padding:.4rem .6rem; border-radius:1rem; }
    h3,h4,p { margin:0 0 .5rem; } article { border-top:1px solid var(--border); padding:1rem 0; }
    article > p,.proof p { color:var(--muted); overflow-wrap:anywhere; } img { display:block; max-width:min(100%, 32rem); max-height:24rem; object-fit:contain; margin:.5rem 0 1rem; border-radius:.75rem; }
    textarea { display:block; width:100%; margin:.5rem 0; } .empty { padding:1rem; } .error { color:var(--danger); }
  `,
})
export class GameCompletionReview {
  private readonly api = inject(AdminGamesQueueApiService);
  readonly items = signal<readonly GamePendingCompletion[]>([]);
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
      const items = await firstValueFrom(this.api.listPendingCompletionsBrowser());
      this.items.set(items);
      for (const item of items) for (const proof of item.evidence) {
        const key = `${item.completionResultId}:${proof.evidenceId}`;
        if (!this.mediaRequested()[key]) {
          this.mediaRequested.update(v => ({ ...v, [key]: true }));
          void this.loadMedia(item.completionResultId, proof.evidenceId, key);
        }
      }
    }
    catch (e) { this.error.set(this.message(e, 'Pending completions could not be loaded.')); }
    finally { this.loading.set(false); }
  }
  mediaUrl(completionId: string, evidenceId: string): string | undefined {
    return this.mediaUrls()[`${completionId}:${evidenceId}`];
  }
  mediaError(completionId: string, evidenceId: string): string | undefined { return this.mediaErrors()[`${completionId}:${evidenceId}`]; }
  decisionError(id: string): string | undefined { return this.decisionErrors()[id]; }
  confirm(id: string): void { this.reason.set(''); this.confirming.set(id); }
  cancel(): void { this.confirming.set(null); this.reason.set(''); }
  async decide(item: GamePendingCompletion, decision: 'approve' | 'reject'): Promise<void> {
    if (decision === 'reject' && !this.reason().trim()) return;
    this.acting.set(true);
    try { await firstValueFrom(this.api.decideCompletionBrowser(item.completionResultId, decision, this.reason().trim())); this.cancel(); await this.load(); }
    catch (e) { this.decisionErrors.update(v => ({ ...v, [item.completionResultId]: this.message(e, 'Winner decision was not saved. Refresh and try again.') })); }
    finally { this.acting.set(false); }
  }
  private async loadMedia(completionId: string, evidenceId: string, key: string): Promise<void> {
    try { const result = await firstValueFrom(this.api.getCompletionEvidenceMediaBrowser(completionId, evidenceId)); this.mediaUrls.update(v => ({ ...v, [key]: result.url })); }
    catch (e) { this.mediaErrors.update(v => ({ ...v, [key]: this.message(e, 'Private proof media could not be opened.') })); }
  }
  private message(error: unknown, fallback: string): string {
    if (error instanceof ApiError && error.status === 403) return 'Your Admin session does not have permission to review completions.';
    if (error instanceof ApiError && error.status === 401) return 'Your Admin session expired. Sign in again.';
    if (error instanceof ApiError && error.status === 503) return 'Game completion service is unavailable. Try again shortly.';
    return fallback;
  }
}
