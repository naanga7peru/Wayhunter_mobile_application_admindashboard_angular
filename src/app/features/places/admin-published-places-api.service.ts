import { inject, Injectable } from '@angular/core';
import { ApiClientService } from '../../core/http/api-client.service';

export const publishedPlacesPermission = 'places.published.read';

export interface PublishedPlace {
  readonly placeId: string;
  readonly placeName: string;
  readonly district: string;
  readonly publicationStatus?: 'Published';
}

interface PublishedPlacesPage {
  readonly items: readonly PublishedPlace[];
  readonly hasNext: boolean;
}

@Injectable({ providedIn: 'root' })
export class AdminPublishedPlacesApiService {
  private readonly api = inject(ApiClientService);

  detail(placeId: string) {
    return this.api.getBrowserAdminRead<PublishedPlace>(
      `/api/admin/places/published/${placeId}`, publishedPlacesPermission,
    );
  }

  list(page: number, search: string, district: string) {
    const params = new URLSearchParams({ page: String(page), search, district });
    return this.api.getBrowserAdminRead<PublishedPlacesPage>(
      `/api/admin/places/published?${params}`, publishedPlacesPermission,
    );
  }
}
