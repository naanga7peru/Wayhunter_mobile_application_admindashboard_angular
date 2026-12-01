import { formatDate } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, LOCALE_ID, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { AdminReadBlockedError } from '../../core/http/api-client.service';
import { ApiError } from '../../core/http/api-error';
import { isApiGuid } from '../../core/http/is-api-guid';
import { AdminBrowserAuthService, RedemptionDecision, redemptionWritePermission } from '../../core/auth/admin-browser-auth.service';
import { UiButton } from '../../shared/ui/button';
import { UiCard } from '../../shared/ui/card';
import { TableColumn, UiDataTable } from '../../shared/ui/data-table';
import { UiSearchInput } from '../../shared/ui/search-input';
import { UiEmptyState, UiErrorState, UiLoadingState } from '../../shared/ui/states';
import { AdminRedemptionApiService, RedemptionQueueItem, RedemptionQueuePage } from './data-access/admin-redemption-api.service';
import { confirmsRedemptionDecision, matchesRedemptionRequest } from './data-access/redemption-response';

type QueueState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; retry: boolean }
  | { kind: 'ready'; result: RedemptionQueuePage };

@Component({
  selector: 'wh-redemption-queue',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiButton, UiCard, UiDataTable, UiSearchInput, UiEmptyState, UiErrorState, UiLoadingState],
  template: `
    <wh-card heading="Pending redemption requests">
      @let current = state();
      @switch (current.kind) {
        @case ('loading') {
          <wh-loading-state message="Loading redemption requests…" />
        }
        @case ('error') {
          <wh-error-state [message]="current.message" [retryLabel]="current.retry ? 'Retry' : ''"
                          (retry)="load(requestedPage())" />
        }
        @case ('ready') {
          @let result = current.result;
          <button whButton variant="outline" (click)="load(result.page)">Refresh requests</button>
          @if (result.items.length) {
            <wh-search-input label="Search this page by request, user or offer ID" [(value)]="query" />
            @if (filtered().length) {
              <wh-data-table bounded caption="Pending redemption requests" [rows]="filtered()"
                             [columns]="columns" [rowKey]="rowKey" />
              @if (canWrite()) {
                <form (submit)="$event.preventDefault(); decide($event, request.value, reason.value)">
                  <fieldset [disabled]="writing()">
                    <legend>Decide a pending redemption</legend>
                    <label for="redemption-decision-request">Request ID</label>
                    <select id="redemption-decision-request" #request required>
                      @for (row of filtered(); track row.requestId) {
                        <option [value]="row.requestId">{{ row.requestId }}</option>
                      }
                    </select>
                    <label>Decision reason <textarea #reason required maxlength="1000"></textarea></label>
                    <button whButton type="submit" value="approve">Approve and debit</button>
                    <button whButton type="submit" value="reject" variant="outline">Reject and release</button>
                  </fieldset>
                </form>
              }
            } @else {
              <wh-empty-state message="No requests on this page match your search." />
            }
          } @else {
            <wh-empty-state [message]="result.totalCount ? 'This page is empty.' : 'No pending redemption requests.'" />
          }
          @if (result.page > 1 || result.page * result.pageSize < result.totalCount) {
            <nav aria-label="Redemption request pages">
              <button whButton variant="outline" [disabled]="result.page <= 1"
                      (click)="load(result.page - 1)">Previous</button>
              <span aria-live="polite">Page {{ result.page }} · {{ result.totalCount }} pending</span>
              <button whButton variant="outline" [disabled]="result.page * result.pageSize >= result.totalCount"
                      (click)="load(result.page + 1)">Next</button>
            </nav>
          }
        }
      }
    </wh-card>
    @if (canWrite()) {
      <wh-card heading="Issue an approved demo voucher">
        <form (submit)="$event.preventDefault(); issue(issueId.value)">
          <fieldset [disabled]="writing()">
            <label>Approved request ID <input #issueId required [value]="approvedRequestId()"></label>
            <button whButton type="submit">Issue or retry</button>
          </fieldset>
        </form>
      </wh-card>
    }
    @if (writing()) { <p role="status">Saving redemption action…</p> }
    @if (writeMessage()) { <p role="status">{{ writeMessage() }}</p> }
  `,
  styles: ['nav { display: flex; align-items: center; flex-wrap: wrap; gap: .75rem; margin-block-start: 1rem; }'],
})
export class RedemptionQueue implements OnInit {
  private readonly api = inject(AdminRedemptionApiService);
  private readonly browserRead = inject(ActivatedRoute, { optional: true })?.parent?.routeConfig?.path === 'admin';
  private readonly browserAuth = this.browserRead ? inject(AdminBrowserAuthService) : null;
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(LOCALE_ID);
  protected readonly state = signal<QueueState>({ kind: 'loading' });
  protected readonly requestedPage = signal(1);
  protected readonly query = signal('');
  private readonly writeActor = computed(() => {
    const session = this.browserAuth?.session();
    return session?.permissions.includes(redemptionWritePermission) ? session.userId : null;
  });
  private readonly readActor = computed(() => {
    const session = this.browserAuth?.session();
    return session?.permissions.includes('redemptions.queue.read') ? session.userId : null;
  });
  protected readonly canWrite = computed(() => this.writeActor() !== null);
  protected readonly writing = signal(false);
  protected readonly writeMessage = signal('');
  protected readonly approvedRequestId = signal('');
  private decision?: { key: string; id: string };
  private readLoad?: Subscription;

  constructor() {
    effect(() => {
      this.writeActor();
      untracked(() => {
        this.approvedRequestId.set('');
        this.decision = undefined;
      });
    });
    if (this.browserRead) {
      effect(() => {
        this.readActor();
        untracked(() => this.load(1));
      });
    }
  }

  protected decide(event: Event, requestId: string, input: string): void {
    const action = ((event as SubmitEvent).submitter as HTMLButtonElement | null)?.value;
    const reason = input.trim();
    const actor = this.writeActor();
    if (!actor || !isApiGuid(requestId) || !reason || (action !== 'approve' && action !== 'reject')) return;
    void this.runDecision(requestId, actor, action, reason);
  }

  private async runDecision(requestId: string, actor: string, action: RedemptionDecision, reason: string): Promise<void> {
    const key = JSON.stringify([actor, requestId, action, reason]);
    if (this.decision?.key !== key) this.decision = { key, id: crypto.randomUUID() };
    const decisionId = this.decision.id;
    await this.write(async () => {
      const result = await this.browserAuth!.changeRedemption(requestId, actor, { kind: action, decisionId, reason });
      if (this.writeActor() !== actor) return;
      if (!confirmsRedemptionDecision(requestId, action, result)) {
        this.writeMessage.set('The server returned an unexpected redemption state. Refresh and verify before retrying.');
        return;
      }
      this.decision = undefined;
      if (action === 'approve') this.approvedRequestId.set(result.requestId);
      this.writeMessage.set(action === 'approve' ? 'Approved. The reserved Coins were debited.' : 'Rejected. The reservation was released.');
    });
  }

  protected async issue(input: string): Promise<void> {
    const requestId = input.trim();
    const actor = this.writeActor();
    if (!actor || !isApiGuid(requestId)) {
      this.writeMessage.set('Enter a valid approved request ID.');
      return;
    }
    await this.write(async () => {
      const result = await this.browserAuth!.changeRedemption(requestId, actor, { kind: 'issue' });
      if (this.writeActor() !== actor) return;
      if (!matchesRedemptionRequest(requestId, result)) {
        this.writeMessage.set('The server returned a different voucher request. Refresh and verify before retrying.');
        return;
      }
      this.writeMessage.set(result.status === 3 ? 'Demo voucher issued.'
        : result.status === 4 ? 'This demo voucher was already used.'
        : result.status === 5 ? 'This demo voucher has expired.'
        : 'The approved request is unissued. Check stock before retrying.');
    });
  }

  private async write(action: () => Promise<void>): Promise<void> {
    if (!this.canWrite() || this.writing()) return;
    this.writing.set(true);
    this.writeMessage.set('');
    try {
      await action();
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status === 401 || status === 403) await this.browserAuth!.verify();
      this.writeMessage.set(error instanceof HttpErrorResponse && typeof error.error?.message === 'string'
        ? error.error.message : status === 403 ? 'Redemption request access is unavailable.'
          : 'The redemption action could not be confirmed.');
    } finally {
      this.writing.set(false);
      this.load(1);
    }
  }
  protected readonly filtered = computed(() => {
    const state = this.state();
    if (state.kind !== 'ready') return [];
    const query = this.query().trim().toLowerCase();
    return state.result.items.filter(row =>
      [row.requestId, row.ownerUserId ?? '', row.offerId].some(value => value.toLowerCase().includes(query)),
    );
  });
  protected readonly rowKey = (row: RedemptionQueueItem) => row.requestId;
  protected readonly columns: readonly TableColumn<RedemptionQueueItem>[] = [
    { id: 'request', heading: 'Request ID', cell: row => row.requestId, reference: true },
    { id: 'user', heading: 'User ID', cell: row => row.ownerUserId ?? 'Restricted', reference: true },
    { id: 'offer', heading: 'Offer ID', cell: row => row.offerId, reference: true },
    { id: 'coins', heading: 'Coins requested', cell: row => String(row.costCoins) },
    { id: 'stock', heading: 'Available stock', cell: row => String(row.availableStock) },
    { id: 'date', heading: 'Requested (UTC)', cell: row => formatDate(row.requestedAtUtc, 'medium', this.locale, 'UTC') },
  ];

  ngOnInit(): void {
    if (!this.browserRead) this.load(1);
  }

  protected load(page: number): void {
    this.readLoad?.unsubscribe();
    this.requestedPage.set(page);
    if (this.browserRead && !this.readActor()) {
      this.state.set({ kind: 'error', retry: false, message: 'Access denied. Your session does not have access to redemption requests.' });
      return;
    }
    this.state.set({ kind: 'loading' });
    this.readLoad = this.api.listPending(page, this.browserRead).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => this.state.set({ kind: 'ready', result }),
      error: (error: unknown) => {
        const denied = error instanceof AdminReadBlockedError ||
          (error instanceof ApiError && [401, 403].includes(error.status));
        const unavailable = error instanceof ApiError && error.status === 503;
        this.state.set({
          kind: 'error',
          retry: !denied,
          message: denied ? 'Access denied. Your session does not have access to redemption requests.'
            : unavailable ? 'The redemption queue is temporarily unavailable.'
            : 'Redemption requests could not be loaded.',
        });
      },
    });
  }
}
