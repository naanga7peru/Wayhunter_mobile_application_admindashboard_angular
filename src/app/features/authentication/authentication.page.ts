import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AdminBrowserAuthService } from '../../core/auth/admin-browser-auth.service';

@Component({
  standalone: true,
  selector: 'wayhunter-authentication-page',
  template: `
    <section class="session-panel pane" aria-labelledby="authentication-title">
      <h2 id="authentication-title">{{ authenticatedWorkspace ? 'Session verification' : 'Admin Authentication' }}</h2>
      @if (!verifiedSession()) {
        <p>Admin session verification is unavailable.</p>
      }
      <dl>
        <div><dt>Account recovery</dt><dd>Unavailable</dd></div>
        <div><dt>Admin session</dt><dd>{{ verifiedSession() ? 'Verified by the Backend' : 'Unavailable' }}</dd></div>
        <div><dt>Sign-in audit history</dt><dd>Unavailable</dd></div>
      </dl>
    </section>
  `,
  styles: `
    .session-panel { max-width: 44rem; }
    .session-panel h2 { margin: 0 0 1rem; font-size: var(--text-section); }
    dl { margin-block: 0; }
    dl div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .4rem 1rem; padding: .75rem 0; border-top: 1px solid var(--line); }
    dt { font-weight: 600; }
    dd { margin: 0; color: var(--muted); }
  `,
})
export class AdminAuthenticationPage {
  private readonly auth = inject(AdminBrowserAuthService);
  protected readonly authenticatedWorkspace = inject(ActivatedRoute, { optional: true })?.parent?.routeConfig?.path === 'admin';
  protected verifiedSession(): boolean {
    return this.authenticatedWorkspace && this.auth.session() !== null;
  }
}
