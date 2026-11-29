import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { AdminBrowserAuthService } from '../../core/auth/admin-browser-auth.service';
import { AdminAuthenticationPage } from './authentication.page';
import { LoginPage } from './login.page';

describe('Admin authentication screens', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('labels the fields and disables credential entry while Admin sign-in is unavailable', () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;

    expect(page.querySelector('#sign-in-status')?.textContent).toContain('Sign-in unavailable');
    expect(page.querySelector('label[for="admin-email"]')?.textContent).toBe('Email address');
    expect(page.querySelector('label[for="admin-password"]')?.textContent).toBe('Password');
    expect(page.querySelectorAll('input:required:disabled')).toHaveLength(2);
    expect(page.querySelector('button[type="submit"]:disabled')?.textContent).toBe('Login');
    expect(
      page
        .querySelector('button[aria-controls="admin-password"]:disabled')
        ?.getAttribute('aria-label'),
    ).toBe('Show password');
  });

  it('cancels form submission without issuing a request', () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    const form: HTMLFormElement = fixture.nativeElement.querySelector('form');
    const submit = new Event('submit', { bubbles: true, cancelable: true });

    expect(form.dispatchEvent(submit)).toBe(false);
    expect(new FormData(form).entries().next().done).toBe(true);
  });

  it('validates credentials and opens the dashboard only after confirmed sign-in', async () => {
    let finish!: (result: 'signed-in') => void;
    const login = vi.fn(() => new Promise<'signed-in'>(resolve => { finish = resolve; }));
    TestBed.overrideProvider(AdminBrowserAuthService, {
      useValue: { ready: signal(true), verify: vi.fn(), login },
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const button = page.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const form = page.querySelector('form')!;
    const email = page.querySelector<HTMLInputElement>('#admin-email')!;
    const password = page.querySelector<HTMLInputElement>('#admin-password')!;
    const enter = (field: HTMLInputElement, value: string) => {
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    };

    expect(page.querySelector('#sign-in-status')?.textContent?.trim()).toBe('');
    expect(button.disabled).toBe(true);
    enter(email, 'bad-email');
    enter(password, 'fixture-password');
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    enter(email, 'admin@example.test');
    fixture.detectChanges();
    expect(button.disabled).toBe(false);
    page.querySelector<HTMLButtonElement>('.password-eye')!.click();
    fixture.detectChanges();
    expect(password.type).toBe('text');

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(login).toHaveBeenCalledExactlyOnceWith('admin@example.test', 'fixture-password');
    finish('signed-in');
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith('/admin/dashboard', { replaceUrl: true });
    expect(password.value).toBe('');
  });

  it('shows the authentication module capabilities as unavailable', () => {
    const fixture = TestBed.createComponent(AdminAuthenticationPage);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;

    expect(Array.from(page.querySelectorAll('dd'), (item) => item.textContent)).toEqual([
      'Unavailable',
      'Unavailable',
      'Unavailable',
    ]);
  });
});
