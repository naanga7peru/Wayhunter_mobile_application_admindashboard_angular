import { ChangeDetectionStrategy, Component, DOCUMENT, HostListener, inject, input, signal, computed } from '@angular/core';
import { UiCard } from '../../../shared/ui/card';
import { UiEmptyState } from '../../../shared/ui/states';
import { UiStatusBadge } from '../../../shared/ui/status-badge';
import { GameStageProofReview } from './game-stage-proof-review';
import { GameCompletionReview } from './game-completion-review';
import { GameLeaderboard } from './game-leaderboard';
import { GameInventory } from './game-inventory';

@Component({
  selector: 'wh-games-contract-section',
  standalone: true,
  imports: [UiCard, UiEmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <wh-card>
      <h3 [id]="headingId()" tabindex="-1">{{ heading() }}</h3>
      <wh-empty-state [message]="message()" />
    </wh-card>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    h3 {
      margin: 0 0 1rem;
      font-size: 1.125rem;
      scroll-margin-block-start: calc(var(--topbar-height, 0px) + 1rem);
    }
    h3:focus-visible { outline: 2px solid var(--accent); outline-offset: .25rem; }
  `,
})
export class GamesContractSection {
  readonly headingId = input.required<string>();
  readonly heading = input.required<string>();
  readonly message = input.required<string>();
}

@Component({
  selector: 'wh-games-management-foundation',
  standalone: true,
  imports: [GamesContractSection, GameStageProofReview, GameCompletionReview, GameLeaderboard, GameInventory, UiStatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './games-management-foundation.html',
  styleUrl: './games-management-foundation.scss',
})
export class GamesManagementFoundation {
  private readonly document = inject(DOCUMENT);

  readonly creationSection = input<{ readonly id: string; readonly heading: string }>();

  protected readonly sections = [
    {
      id: 'adm10-game-inventory',
      heading: 'Game Inventory & Details',
      message: 'Unavailable until the Admin game inventory and detail APIs are available.',
    },
    {
      id: 'adm10-stage-proof',
      heading: 'Stage Proof Review',
      message: 'Unavailable until Admin APIs can list submitted proofs, grant protected evidence access, and record stage decisions.',
    },
    {
      id: 'adm10-winner-review',
      heading: 'Final Completion & Winner Review',
      message: 'Unavailable until Admin APIs can list eligible completions, grant protected evidence access, and record winner decisions.',
    },
    {
      id: 'adm10-anti-cheat',
      heading: 'Anti-Cheat Review',
      message: 'Unavailable until the Backend provides an authorized anti-cheat review contract.',
    },
    {
      id: 'adm10-leaderboards',
      heading: 'Leaderboards',
      message: 'Unavailable until an approved Admin Game leaderboard API provides verified rankings.',
    },
  ] as const;

  private readonly selectedFragment = signal(
    this.document.location.hash.slice(1)
  );

  protected readonly activeSection = computed(() => {
    const selected = this.selectedFragment();
    const creation = this.creationSection();

    if (creation && selected === creation.id) {
      return selected;
    }

    if (this.sections.some(section => section.id === selected)) {
      return selected;
    }

    return creation?.id ?? this.sections[0].id;
  });

  protected readonly activeHeading = computed(() => {
    const active = this.activeSection();
    const creation = this.creationSection();

    if (creation?.id === active) {
      return creation.heading;
    }

    return this.sections.find(section => section.id === active)?.heading
      ?? 'Games Management';
  });

  protected sectionLink(headingId: string): string {
    const { pathname, search } = this.document.location;
    return `${pathname}${search}#${headingId}`;
  }

  @HostListener('window:popstate')
  @HostListener('window:hashchange')
  protected syncNavigation(): void {
    this.selectedFragment.set(
      this.document.location.hash.slice(1)
    );
  }

  protected jumpToSection(
    event: MouseEvent,
    headingId: string
  ): void {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.button !== 0
    ) {
      return;
    }

    event.preventDefault();

    if (this.activeSection() !== headingId) {
      this.document.defaultView?.history.pushState(
        this.document.defaultView.history.state,
        '',
        this.sectionLink(headingId)
      );
    }

    this.selectedFragment.set(headingId);

    this.document.defaultView?.requestAnimationFrame(() => {
      const heading = this.document.getElementById(
        'active-games-section-heading'
      );

      heading?.focus({ preventScroll: true });

      heading?.scrollIntoView({
        block: 'start',
        behavior: 'instant'
      });
    });
  }
}
