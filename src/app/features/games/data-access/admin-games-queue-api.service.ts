import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClientService } from '../../../core/http/api-client.service';
import type { GameAdminQueueItemDto } from '../game-creation-queue';

interface GameCreationQueuePage {
  readonly items: readonly GameAdminQueueItemDto[];
  readonly hasNext: boolean;
}

export interface GameLeaderboardEntry {
  readonly userId: string;
  readonly displayName: string;
  readonly position: number;
  readonly score: number;
}

export interface GamePendingStageProof {
  readonly gameId: string;
  readonly gameTitle: string;
  readonly playerUserId: string;
  readonly attemptId: string;
  readonly evidenceId: string;
  readonly stepNumber: number;
  readonly submittedAtUtc: string;
}

export interface GamePendingCompletion {
  readonly completionResultId: string;
  readonly gameId: string;
  readonly gameTitle: string;
  readonly attemptId: string;
  readonly playerUserId: string;
  readonly completedAtUtc: string;
  readonly evidence: readonly { readonly evidenceId: string; readonly stepNumber: number; readonly submittedAtUtc: string }[];
}

@Injectable({ providedIn: 'root' })
export class AdminGamesQueueApiService {
  private readonly api = inject(ApiClientService);

  listPendingBrowser(): Observable<readonly GameAdminQueueItemDto[]> {
    return this.api
      .getBrowserAdminRead<readonly GameAdminQueueItemDto[]>(
        '/api/admin/games/reviews/pending', 'games.creation-queue.read',
      )
      .pipe(map(rows => rows.map(mapQueueItem)));
  }

  decideCreationBrowser(
    gameId: string,
    decision: 'approve' | 'reject',
    reason: string,
  ): Observable<unknown> {
    const body = decision === 'approve' ? {} : { reason };
    return this.api.postBrowserAdminWrite<unknown>(
      `/api/admin/games/reviews/${encodeURIComponent(gameId)}/${decision}`,
      body,
      'games.creation-queue.write',
    );
  }

  list(): Observable<readonly GameAdminQueueItemDto[]> {
    return this.api
      .getAdminRead<readonly GameAdminQueueItemDto[]>('/api/admin/games/reviews/pending')
      .pipe(map((rows) => rows.map(mapQueueItem)));
  }

  listBrowser(page: number, pageSize: number, search: string) {
    const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize), search });
    return this.api.getBrowserAdminRead<GameCreationQueuePage>(
      `/api/admin/games/reviews/creation-queue?${query}`, 'games.creation-queue.read',
    ).pipe(map(result => ({ ...result, items: result.items.map(mapQueueItem) })));
  }

  listLeaderboardBrowser(): Observable<readonly GameLeaderboardEntry[]> {
    return this.api.getBrowserAdminRead<readonly GameLeaderboardEntry[]>(
      '/api/admin/games/reviews/leaderboard',
      'games.leaderboard.read',
    );
  }

  listPendingProofsBrowser() {
    return this.api.getBrowserAdminRead<readonly GamePendingStageProof[]>(
      '/api/admin/games/stage-proofs/pending', 'games.stage-proofs.read',
    );
  }

  getCreatorPictureMediaBrowser(
    gameId: string,
    stepNumber: number,
    mediaId: string,
  ) {
    return this.api.getBrowserAdminRead<{
      readonly url: string;
      readonly expiresAtUtc: string;
    }>(
      `/api/admin/games/reviews/${encodeURIComponent(gameId)}/stages/${stepNumber}/pictures/${encodeURIComponent(mediaId)}/media`,
      'games.creation-queue.read',
    );
  }

  getStageProofMediaBrowser(evidenceId: string) {
    return this.api.getBrowserAdminRead<{ readonly url: string; readonly expiresAtUtc: string }>(
      `/api/admin/games/stage-proofs/${encodeURIComponent(evidenceId)}/media`, 'games.stage-proofs.read',
    );
  }

  decideStageProofBrowser(evidenceId: string, decision: 'approve' | 'reject', reason: string) {
    return this.api.postBrowserAdminWrite<unknown>(
      `/api/admin/games/stage-proofs/${encodeURIComponent(evidenceId)}/decision`,
      { decision, reason: reason || null }, 'games.stage-proofs.write',
    );
  }

  listPendingCompletionsBrowser() {
    return this.api.getBrowserAdminRead<readonly GamePendingCompletion[]>(
      '/api/admin/games/completions/pending', 'games.completions.read',
    );
  }

  getCompletionEvidenceMediaBrowser(completionId: string, evidenceId: string) {
    return this.api.getBrowserAdminRead<{ readonly url: string; readonly expiresAtUtc: string }>(
      `/api/admin/games/completions/${encodeURIComponent(completionId)}/evidence/${encodeURIComponent(evidenceId)}/media`, 'games.completions.read',
    );
  }

  decideCompletionBrowser(completionId: string, decision: 'approve' | 'reject', reason: string) {
    return this.api.postBrowserAdminWrite<unknown>(
      `/api/admin/games/completions/${encodeURIComponent(completionId)}/decision`,
      { decision, reason: reason || null }, 'games.completions.write',
    );
  }
}

function mapQueueItem({
  gameId,
  creatorUserId,
  creatorNameSnapshot,
  gameTitle,
  description,
  district,
  latitude,
  longitude,
  stages,
  submittedAtUtc,
  isFlaggedForReview,
}: GameAdminQueueItemDto): GameAdminQueueItemDto {
  return {
    gameId, creatorUserId, creatorNameSnapshot, gameTitle, description, district, latitude, longitude, stages, submittedAtUtc,
    ...(typeof isFlaggedForReview === 'boolean' ? { isFlaggedForReview } : {}),
  };
}
