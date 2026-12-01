import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'wh-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (heading(); as title) { <h2>{{ title }}</h2> }
    <ng-content />
  `,
  styles: `
    :host {
      display: block; min-width: 0; padding: clamp(var(--space-2), 2vw, var(--space-3));
      border: 1px solid var(--line); border-radius: var(--radius-panel);
      background: var(--glass); box-shadow: var(--panel-shadow); backdrop-filter: var(--panel-backdrop, blur(12px));
    }
    h2 { margin: 0 0 var(--space-2); font: 650 var(--text-section)/1.3 var(--heading-font); text-wrap: pretty; }
  `,
})
export class UiCard {
  readonly heading = input('');
}
