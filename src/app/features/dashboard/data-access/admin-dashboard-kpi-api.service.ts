import { inject, Injectable } from '@angular/core';
import { EMPTY, Observable, expand, map, reduce, throwError } from 'rxjs';
import { AdminRedemptionApiService } from '../../redemptions-settlements/data-access/admin-redemption-api.service';
import { AdminGamesQueueApiService } from '../../games/data-access/admin-games-queue-api.service';
import { AdminHunterApiService } from '../../hunter-verification/admin-hunter-api.service';

/** Exact, authorized counts only. No demo/fixture fallback and no inferred totals. */
@Injectable({ providedIn: 'root' })
export class AdminDashboardKpiApiService {
  private readonly hunter = inject(AdminHunterApiService);
  private readonly games = inject(AdminGamesQueueApiService);
  private readonly redemptions = inject(AdminRedemptionApiService);

  pendingHunterReviews(): Observable<number> {
    // This existing endpoint is already the complete Pending Review queue, not a page.
    return this.hunter.listPending(true).pipe(map(rows => {
      if (!Array.isArray(rows)) throw new Error('Invalid Hunter pending queue.');
      return rows.length;
    }));
  }

  pendingGameCreationReviews(): Observable<number> {
    // Backend returns { items, hasNext } rather than a total. Fetch the entire queue
    // in bounded pages; never label a first-page count as the complete total.
    const pageSize = 100; // verified Backend supports pageSize 1–100
    const maxPages = 50;
    return this.games.listBrowser(1, pageSize, '').pipe(
      expand((page, index) => {
        if (!page?.hasNext) return EMPTY;
        if (index + 1 >= maxPages) {
          return throwError(() => new Error('Game queue exceeds Dashboard count limit.'));
        }
        return this.games.listBrowser(index + 2, pageSize, '');
      }),
      reduce((count, page) => {
        if (!page || !Array.isArray(page.items) || typeof page.hasNext !== 'boolean' ||
            page.items.length > pageSize || (page.hasNext && page.items.length !== pageSize)) {
          throw new Error('Invalid paginated Game queue.');
        }
        return count + page.items.length;
      }, 0),
    );
  }

  pendingVoucherRequests(): Observable<number> {
    return this.redemptions.listPending(1, true).pipe(map(page => {
      if (!page || !Number.isSafeInteger(page.totalCount) || page.totalCount < 0) {
        throw new TypeError('Invalid pending redemption count.');
      }
      return page.totalCount;
    }));
  }
}
