import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { UiCard } from '../../shared/ui/card';
import { LiveCampaigns } from './live-campaigns';

@Component({
  standalone: true,
  selector: 'wayhunter-campaigns-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LiveCampaigns, UiCard],
  templateUrl: './campaigns.page.html',
  styleUrl: './campaigns.page.scss',
})
export class CampaignsPage {
  protected readonly authenticatedWorkspace =
    inject(ActivatedRoute, { optional: true })?.parent?.routeConfig?.path === 'admin';
}
