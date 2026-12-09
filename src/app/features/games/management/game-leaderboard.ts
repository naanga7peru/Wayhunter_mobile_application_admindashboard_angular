import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import {
  AdminGamesQueueApiService,
  GameLeaderboardEntry,
} from '../data-access/admin-games-queue-api.service';

@Component({
  selector: 'wh-game-leaderboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './game-leaderboard.html',
  styleUrl: './game-leaderboard.scss',
})
export class GameLeaderboard implements OnInit {
  private readonly api = inject(AdminGamesQueueApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly rows = signal<readonly GameLeaderboardEntry[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly search = signal('');
  readonly loadedAt = signal<string | null>(null);

  readonly podium = computed(() => this.rows().slice(0, 3));

  readonly filteredRows = computed(() => {
    const query = this.search().trim().toLowerCase();

    return this.rows().filter(row =>
      row.displayName.toLowerCase().includes(query) ||
      String(row.position) === query
    );
  });

  readonly totalWins = computed(() =>
    this.rows().reduce((total, row) => total + row.score, 0)
  );

  ngOnInit(): void {
    this.load();
  }

  updateSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  load(): void {
    if (this.loading()) return;

    this.loading.set(true);
    this.error.set('');
    this.rows.set([]);
    this.loadedAt.set(null);

    this.api.listLeaderboardBrowser()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: rows => {
          if (!this.isValid(rows)) {
            this.error.set('The server returned invalid ranking data.');
            return;
          }

          this.rows.set([...rows].sort(
            (a, b) => a.position - b.position
          ));

          this.loadedAt.set(new Date().toLocaleString());
        },

        error: (error: unknown) => {
          const status = (error as { status?: number } | null)?.status;

          this.error.set(
            status === 401
              ? 'Your Admin session has expired. Sign in again.'
              : status === 403
                ? 'Your account does not have leaderboard permission.'
                : status === 503
                  ? 'The leaderboard service is currently unavailable.'
                  : 'Could not load rankings. Check the connection and retry.'
          );
        },
      });
  }

  private isValid(rows: unknown): rows is readonly GameLeaderboardEntry[] {
    if (!Array.isArray(rows) || rows.length > 50) return false;

    const users = new Set<string>();
    const positions = new Set<number>();

    for (const row of rows) {
      if (
        !row ||
        typeof row.userId !== 'string' ||
        !row.userId.trim() ||
        typeof row.displayName !== 'string' ||
        !row.displayName.trim() ||
        !Number.isSafeInteger(row.position) ||
        row.position < 1 ||
        row.position > rows.length ||
        !Number.isSafeInteger(row.score) ||
        row.score < 1 ||
        users.has(row.userId) ||
        positions.has(row.position)
      ) {
        return false;
      }

      users.add(row.userId);
      positions.add(row.position);
    }

    return true;
  }

  medal(position: number): string {
    return position === 1 ? 'GOLD'
      : position === 2 ? 'SILVER'
      : 'BRONZE';
  }
}