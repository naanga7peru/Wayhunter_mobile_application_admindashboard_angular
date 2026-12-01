import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
import { UiEmptyState, UiLoadingState } from './states';

export interface TableColumn<Row> {
  readonly id: string;
  readonly heading: string;
  readonly cell: (row: Row) => string | number | null | undefined;
  readonly reference?: boolean;
}

@Component({
  selector: 'wh-data-table',
  standalone: true,
  imports: [UiLoadingState, UiEmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <wh-loading-state [message]="loadingMessage()" />
    } @else if (rows().length === 0) {
      <wh-empty-state [message]="emptyMessage()" />
    } @else {
      <div class="scroll" [class.bounded]="bounded()" role="region" [attr.aria-label]="caption() + ' table scroll area'" tabindex="0">
        <table>
          <caption>{{ caption() }}</caption>
          <thead>
            <tr>
              @for (column of columns(); track column.id) {
                <th scope="col">{{ column.heading }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track rowKey()(row)) {
              <tr>
                @for (column of columns(); track column.id) {
                  @let value = column.cell(row);
                  <td>
                    @if (column.reference && typeof value === 'string' && value.length > 12) {
                      <code [title]="value"><span aria-hidden="true">{{ value.slice(0, 8) }}&#8230;</span><span class="visually-hidden">{{ value }}</span></code>
                    } @else {
                      <ng-container>{{ value ?? '—' }}</ng-container>
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .scroll { overflow-x: auto; border: 1px solid var(--line); border-radius: var(--radius-control); }
    .scroll.bounded { max-height: min(27rem, 58vh); overflow: auto; }
    .bounded thead th { position: sticky; inset-block-start: 0; z-index: 1; }
    code { white-space: nowrap; }
    table { width: 100%; min-width: var(--table-min-width, 0); border-collapse: collapse; text-align: start; font-size: var(--table-font-size, .875rem); }
    caption, th, td { padding: .75rem var(--table-cell-inline, var(--space-2)); overflow-wrap: var(--table-wrap, anywhere); vertical-align: top; }
    caption { text-align: start; font-weight: 700; }
    th, td { border-block-start: 1px solid var(--line); text-align: start; }
    th { background: var(--table-header, var(--surface-secondary)); color: var(--ink); }
    tbody tr:nth-child(odd) { background: var(--table-row, var(--warm-ivory)); }
    tbody tr:hover { background: var(--wash); }
    th:last-child, td:last-child { text-align: var(--table-last-align, start); }
  `,
})
export class UiDataTable<Row> {
  readonly caption = input.required<string>();
  readonly rows = input.required<readonly Row[]>();
  readonly columns = input.required<readonly TableColumn<Row>[]>();
  readonly rowKey = input.required<(row: Row) => string | number>();
  readonly loading = input(false, { transform: booleanAttribute });
  readonly bounded = input(false, { transform: booleanAttribute });
  readonly loadingMessage = input('Loading records…');
  readonly emptyMessage = input('No records to display.');
}
