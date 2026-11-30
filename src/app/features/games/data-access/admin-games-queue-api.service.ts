import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClientService } from '../../../core/http/api-client.service';
import type { GameAdminQueueItemDto } from '../game-creation-queue';

interface GameCreationQueuePage {
  readonly items: readonly GameAdminQueueItemDto[];
  readonly hasNext: boolean;
}

@Injectable({ providedIn: 'root' })
export class AdminGamesQueueApiService {
  private readonly api = inject(ApiClientService);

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
}

function mapQueueItem({
  gameId,
  creatorUserId,
  creatorNameSnapshot,
  gameTitle,
  submittedAtUtc,
  isFlaggedForReview,
}: GameAdminQueueItemDto): GameAdminQueueItemDto {
  return {
    gameId, creatorUserId, creatorNameSnapshot, gameTitle, submittedAtUtc,
    ...(typeof isFlaggedForReview === 'boolean' ? { isFlaggedForReview } : {}),
  };
}
