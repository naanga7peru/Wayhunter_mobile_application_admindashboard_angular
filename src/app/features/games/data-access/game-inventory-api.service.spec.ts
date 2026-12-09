import { describe, expect, it } from 'vitest';
import { validDetail, validPage } from './game-inventory-api.service';

const gameId = '85110036-4d98-4530-84e2-8aef33722ee2';
const item = {
  id: gameId, title: 'Adventure Preview Test', district: 'Colombo',
  creatorUserId: 'creator-id', creatorDisplayName: 'Creator', status: 'Published',
  stageCount: 1, attemptCount: 1, hasWinner: false,
  submittedAtUtc: '2026-12-08T18:00:00Z', approvedAtUtc: '2026-12-08T18:06:45Z',
  expiresAtUtc: '2027-01-07T18:06:45Z',
};

describe('game inventory response validation', () => {
  it('accepts bounded real inventory data and rejects fabricated status', () => {
    const page = { page: 1, pageSize: 20, total: 1, totalSearch: 1,
      statusCounts: [{ status: 'Published', count: 1 }], items: [item] };
    expect(validPage(page)).toBe(true);
    expect(validPage({ ...page, items: [{ ...item, status: 'Won' }] })).toBe(false);
    expect(validPage({ ...page, items: Array(21).fill(item) })).toBe(false);
  });

  it('requires verified picture references to be consistent', () => {
    const detail = { ...item, description: null, latitude: null, longitude: null,
      durationMinutes: 60, rejectionReason: null, disabledReason: null,
      isFlaggedForReview: false, flagReason: null,
      completedAttemptCount: 0, rejectedAttemptCount: 0, winner: null,
      stages: [{ stepNumber: 1, textClues: ['Play come join'],
        hasVerifiedPicture: true, pictureMediaId: 'd33523f6-0224-4f14-99f3-579d9faf8506' }] };
    expect(validDetail(detail)).toBe(true);
    expect(validDetail({ ...detail, stages: [{ ...detail.stages[0], pictureMediaId: null }] })).toBe(false);
  });
});
