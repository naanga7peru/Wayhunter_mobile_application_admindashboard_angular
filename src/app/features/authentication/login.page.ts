import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AdminAuthResult, AdminBrowserAuthService } from '../../core/auth/admin-browser-auth.service';
import { LoginPointerTrail } from './login-pointer-trail';

const rainColors = ['#e7b753', '#f4d598', '#fff0b8'];

@Component({
  standalone: true,
  selector: 'wayhunter-login-page',
  imports: [ReactiveFormsModule, LoginPointerTrail],
  template: `
    <main class="login-screen">
          <svg class="luxury-background" viewBox="0 0 1600 1000" preserveAspectRatio="none"
            aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id="adm01-metal" x1="0" y1="1" x2="1" y2="0">
                <stop stop-color="#8d4f0b" />
                <stop offset=".22" stop-color="#df9d31" />
                <stop offset=".43" stop-color="#fff2ae" />
                <stop offset=".5" stop-color="#fff9dc" />
                <stop offset=".62" stop-color="#e9ad44" />
                <stop offset=".85" stop-color="#9f6115" />
                <stop offset="1" stop-color="#f3bd58" />
              </linearGradient>
              <linearGradient id="adm01-wire">
                <stop stop-color="#966317" stop-opacity=".45" />
                <stop offset=".33" stop-color="#f4b640" />
                <stop offset=".52" stop-color="#fff0aa" />
                <stop offset=".78" stop-color="#dda33d" />
                <stop offset="1" stop-color="#966317" stop-opacity=".45" />
              </linearGradient>
              <linearGradient id="adm01-upright-wire" href="#adm01-wire"
                gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="200" y2="640" />
              <linearGradient id="adm01-liquid" gradientUnits="userSpaceOnUse"
                x1="0" y1="0" x2="210" y2="0" spreadMethod="repeat" gradientTransform="skewX(-18)">
                <stop stop-color="#9b5917" stop-opacity="0" />
                <stop offset=".24" stop-color="#864707" stop-opacity=".36" />
                <stop offset=".47" stop-color="#D69C32" stop-opacity=".16" />
                <stop offset=".59" stop-color="#F3D48D" stop-opacity=".56" />
                <stop offset=".64" stop-color="#fff8df" stop-opacity=".88" />
                <stop offset=".69" stop-color="#ffdf92" stop-opacity=".55" />
                <stop offset=".76" stop-color="#B57916" stop-opacity=".25" />
                <stop offset=".84" stop-color="#fff1b8" stop-opacity=".32" />
                <stop offset="1" stop-color="#9b5917" stop-opacity="0" />
              </linearGradient>
              <path id="adm01-upper-shape" d="M0 214C83 96 174 41 253 0H442C351 54 279 52 177 99 86 140 34 191 0 235Z" />
              <clipPath id="adm01-upper-clip"><use href="#adm01-upper-shape" /></clipPath>
              <path id="adm01-lower-shape" d="M1600 678C1443 731 1388 813 1302 875 1238 922 1155 944 1004 970 1287 953 1402 857 1600 834Z" />
              <clipPath id="adm01-lower-clip"><use href="#adm01-lower-shape" /></clipPath>
              <path id="adm01-fold-shape" d="M0 230C115 139 188 129 318 121 460 112 553 82 600 0V78C523 154 409 157 298 184 252 195 205 209 173 230Z" />
              <clipPath id="adm01-fold-clip"><use href="#adm01-fold-shape" /></clipPath>
            </defs>
            <path class="blue-fold" d="M0 207C155 94 403 151 642 0H478C325 96 103 91 0 151ZM1600 341C1469 560 1490 687 1198 798L1600 741Z" />
            <use class="corner-ribbon" href="#adm01-upper-shape" />
            <g clip-path="url(#adm01-upper-clip)">
              <path class="liquid-ridge" d="M0 222C75 125 138 84 203 49S260 24 307 0" />
              <rect class="liquid-flow liquid-flow--upper" x="-210" width="652" height="235" />
            </g>
            <use class="corner-ribbon" href="#adm01-lower-shape" />
            <g clip-path="url(#adm01-lower-clip)">
              <path class="liquid-ridge" d="M1600 760C1461 797 1405 860 1315 907S1170 947 1070 960" />
              <rect class="liquid-flow liquid-flow--lower" x="794" y="678" width="1016" height="292" />
            </g>
            <g class="gold-wires">
              <path id="adm01-wire-0" pathLength="100" d="M0 337C178 39 374 167 603 0" />
              <use class="line-reflection" href="#adm01-wire-0" />
              <path id="adm01-wire-1" pathLength="100" d="M1050 163C1332 -42 1370 -28 1600 151" />
              <use class="line-reflection" href="#adm01-wire-1" />
              <path id="adm01-wire-2" pathLength="100" d="M0 604C201 592 300 747 419 810" />
              <use class="line-reflection" href="#adm01-wire-2" />
              <path id="adm01-wire-3" pathLength="100" d="M0 785C184 752 243 838 402 837" />
              <use class="line-reflection" href="#adm01-wire-3" />
              <path id="adm01-wire-4" pathLength="100" d="M1130 760C1435 757 1470 586 1600 498" />
              <use class="line-reflection" href="#adm01-wire-4" />
              <path id="adm01-wire-5" pathLength="100" d="M845 1000C1020 932 1200 944 1328 883S1503 765 1600 739" />
              <use class="line-reflection" href="#adm01-wire-5" />
              <path id="adm01-wire-6" class="upright-wire" pathLength="100" d="M141 390V595" />
              <use class="line-reflection" href="#adm01-wire-6" />
              <path id="adm01-wire-7" class="upright-wire" pathLength="100" d="M158 269V638" />
              <use class="line-reflection" href="#adm01-wire-7" />
              <path id="adm01-wire-8" class="upright-wire" pathLength="100" d="M176 315V638" />
              <use class="line-reflection" href="#adm01-wire-8" />
              <path id="adm01-wire-9" class="upright-wire" pathLength="100" d="M1416 284V553" />
              <use class="line-reflection" href="#adm01-wire-9" />
              <path id="adm01-wire-10" class="upright-wire" pathLength="100" d="M1432 200V586" />
              <use class="line-reflection" href="#adm01-wire-10" />
              <path id="adm01-wire-11" class="upright-wire" pathLength="100" d="M1447 288V539" />
              <use class="line-reflection" href="#adm01-wire-11" />
            </g>
          </svg>
      <div class="golden-rain" aria-hidden="true">
        @for (particle of rainParticles; track $index) {
          <span class="rain-particle"
            [style.inset-inline-start.%]="particle.position"
            [style.--particle-size]="particle.size + 'px'"
            [style.--particle-duration]="particle.duration + 's'"
            [style.--particle-delay]="particle.delay + 's'"
            [style.--particle-opacity]="particle.opacity"
            [style.color]="particle.color"></span>
        }
      </div>
      <div class="login-card">
        <div class="welcome-panel" aria-hidden="true">
          <div class="glass">
            <svg class="panel-fold" viewBox="0 0 600 230" preserveAspectRatio="none" focusable="false">
              <path fill="#092554" d="M0 230H600V5C551 159 387 156 233 185 166 198 123 211 91 230Z" />
              <use fill="url(#adm01-metal)" href="#adm01-fold-shape" />
              <path fill="#fff5d5" fill-opacity=".62" stroke="#fff7e4" stroke-width="2"
                d="M0 230C115 139 188 129 318 121 460 112 553 82 600 0V32C535 119 449 132 316 144 194 156 108 181 65 230Z" />
              <g clip-path="url(#adm01-fold-clip)">
                <rect class="liquid-flow liquid-flow--fold" x="-210" width="810" height="230" />
              </g>
            </svg>
          </div>
          <div class="welcome-copy">
            <img class="brand-mark" src="branding/wayhunter-official-logo.png" width="1405" height="793" alt="" />
            <p class="welcome-title">Welcome<br /> back!</p>
            <div class="welcome-ornament">✦</div>
          </div>
        </div>
        <section class="login-pane" aria-labelledby="sign-in-title">
          <h1 id="sign-in-title">WAYHUNTER ADMIN</h1>
          <p id="sign-in-status" class="sign-in-status" role="status">@if (!auth.ready() && !submitting()) {
            <strong>Sign-in unavailable</strong>
            {{ message() || 'Credential entry is disabled until the server can verify Admin browser sessions.' }}
          } @else {
            {{ message() }}
          }</p>
          @if (logoutUnconfirmed()) {
            <button type="button" [disabled]="submitting()" (click)="retrySignOut()">Retry sign-out</button>
          }
          <form
            aria-labelledby="sign-in-title"
            aria-describedby="sign-in-status"
            [formGroup]="form"
            (ngSubmit)="signIn()"
          >
            <fieldset [disabled]="!auth.ready() || submitting()">
              <label for="admin-email">Email address</label>
              <div class="credential-field">
                <svg class="field-icon" aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M3 5h18v14H3zM3 6l9 7 9-7" />
                </svg>
                <input id="admin-email" type="email" autocomplete="username" formControlName="email" required />
              </div>
              <label for="admin-password">Password</label>
              <div class="credential-field">
                <svg class="field-icon" aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                <input id="admin-password" [type]="visible() ? 'text' : 'password'"
                  autocomplete="current-password" formControlName="password" required />
                <button
                  class="password-eye"
                  type="button"
                  [attr.aria-label]="visible() ? 'Hide password' : 'Show password'"
                  [attr.aria-pressed]="visible()"
                  aria-controls="admin-password"
                  (click)="visible.set(!visible())"
                >
                  <svg
                    aria-hidden="true"
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                  >
                    <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
                    <circle cx="12" cy="12" r="2.5" />
                    <path d="M4 20 20 4" />
                  </svg>
                </button>
              </div>
              <button class="sign-in" type="submit" [disabled]="form.invalid || submitting()">{{ submitting() ? 'Signing in…' : 'Login' }}</button>
            </fieldset>
          </form>
        </section>
      </div>
      <wh-login-pointer-trail aria-hidden="true" />
    </main>
  `,
  styleUrls: ['./login.page.scss', './login-background.scss', './login-motion.scss'],
})
export class LoginPage {
  protected readonly rainParticles = Array.from({ length: 28 }, (_, index) => {
    const duration = 10 + Math.random() * 9;
    return {
      position: 2 + 96 * ((index % 14) + Math.random()) / 14,
      size: 1.5 + Math.random() * 1.7,
      duration,
      delay: -duration * Math.random(),
      opacity: 0.25 + Math.random() * 0.4,
      color: rainColors[index % rainColors.length],
    };
  });

  protected readonly auth = inject(AdminBrowserAuthService);
  private readonly router = inject(Router);
  protected readonly submitting = signal(false);
  protected readonly visible = signal(false);
  protected readonly logoutUnconfirmed = signal(Boolean(this.router.currentNavigation()?.extras.state?.['logoutUnconfirmed']));
  protected readonly message = signal(this.logoutUnconfirmed() ? 'The server could not confirm sign-out.' : '');
  protected readonly form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(1024)] }),
  });

  constructor() {
    void this.auth.verify();
  }

  protected async retrySignOut(): Promise<void> {
    this.submitting.set(true);
    try {
      if (await this.auth.logout()) {
        this.logoutUnconfirmed.set(false);
        this.message.set('');
        await this.auth.verify();
      }
    } finally {
      this.submitting.set(false);
    }
  }

  protected async signIn(): Promise<void> {
    if (!this.auth.ready() || this.form.invalid || this.submitting()) return;
    this.submitting.set(true);
    this.message.set('');
    const { email, password } = this.form.getRawValue();
    let result: AdminAuthResult;
    try {
      result = await this.auth.login(email.trim(), password);
    } finally {
      this.form.controls.password.reset();
      this.visible.set(false);
      this.submitting.set(false);
    }
    if (result === 'signed-in') {
      await this.router.navigateByUrl('/admin/dashboard', { replaceUrl: true });
      return;
    }
    const messages = {
      invalid: 'Check your credentials and Administrator access.',
      unauthorized: 'This session could not be authorized for Administrator access.',
      throttled: 'Too many sign-in attempts. Try again later.',
      unavailable: 'The sign-in service is unavailable. Try again later.',
    };
    this.message.set(messages[result]);
  }
}
