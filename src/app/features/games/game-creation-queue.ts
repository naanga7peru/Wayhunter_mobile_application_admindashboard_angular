import { InjectionToken } from '@angular/core';

export interface GameAdminQueueItemDto {
  readonly gameId: string;
  readonly creatorUserId: string;
  readonly creatorNameSnapshot: string;
  readonly gameTitle: string;
  readonly description?: string | null;
  readonly district?: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
  readonly stages?: readonly { readonly stepNumber: number; readonly textHint: string | null; readonly photoMediaId?: string | null }[];
  readonly isFlaggedForReview?: boolean;
  readonly submittedAtUtc: string;
}

export const GAME_CREATION_QUEUE_SOURCE = new InjectionToken<() => Promise<readonly GameAdminQueueItemDto[]>>(
  'Game creation queue source',
  {
    factory: () => async () => (await import('./data-access/game-creation-queue-demo')).DEMO_GAME_CREATION_QUEUE,
  },
);
