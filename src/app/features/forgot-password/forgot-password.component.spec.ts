import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Subject, of, throwError } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { LoggerService } from '@services/logger.service';
import { ForgotPasswordComponent } from './forgot-password.component';

describe('ForgotPasswordComponent', () => {
  let fixture: ComponentFixture<ForgotPasswordComponent>;
  let authService: jasmine.SpyObj<AuthService>;
  let navigate: jasmine.Spy;

  function create(): void {
    TestBed.configureTestingModule({
      imports: [ForgotPasswordComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: AuthService, useValue: authService },
        { provide: LoggerService, useValue: { createLogger: () => ({ error: () => {} }) } }
      ]
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(ForgotPasswordComponent);
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function type(value: string): void {
    const input = el().querySelector<HTMLInputElement>('input[name="username"]')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submitButton(): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>('button[type="submit"]')!;
  }

  function submit(): void {
    submitButton().click();
    fixture.detectChanges();
  }

  function shownError(): string | null {
    return el().querySelector('.forgot-password-card__error')?.textContent?.trim() ?? null;
  }

  beforeEach(() => {
    authService = jasmine.createSpyObj('AuthService', ['forgotPassword']);
  });

  it('asks for an email or username and sends nothing when the field is empty', fakeAsync(() => {
    create();

    submit();

    expect(shownError()).toBe('Please enter your username or email');
    expect(authService.forgotPassword).not.toHaveBeenCalled();
  }));

  it('requests a reset for what was typed and shows the confirmation', fakeAsync(() => {
    create();
    authService.forgotPassword.and.returnValue(of(undefined));
    type('jane@example.com');

    submit();

    expect(authService.forgotPassword).toHaveBeenCalledOnceWith('jane@example.com');
    expect(el().querySelector('form')).toBeNull();
    expect(el().querySelector('.forgot-password-card__success h3')?.textContent).toBe('Check your email');
  }));

  it('confirms in the same words whether or not the account exists', fakeAsync(() => {
    create();
    authService.forgotPassword.and.returnValue(of(undefined));
    type('nobody@example.com');

    submit();

    const text = el().querySelector('.forgot-password-card__success')?.textContent ?? '';
    expect(text).toContain("We've sent password reset instructions to your email address.");
    expect(text).not.toContain('nobody@example.com');
  }));

  it('disables the button while the request is in flight', fakeAsync(() => {
    create();
    const pending = new Subject<void>();
    authService.forgotPassword.and.returnValue(pending);
    type('jane@example.com');

    submit();
    expect(submitButton().disabled).toBeTrue();

    pending.error(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(submitButton().disabled).toBeFalse();
  }));

  it('shows a generic error and keeps the form when the request fails', fakeAsync(() => {
    create();
    authService.forgotPassword.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 500, error: { detail: 'SMTP connection refused' }
    })));
    type('jane@example.com');

    submit();

    expect(shownError()).toBe('Something went wrong. Please try again.');
    expect(el().querySelector('form')).not.toBeNull();
    expect(el().querySelector('.forgot-password-card__success')).toBeNull();
  }));

  it('clears the error when the field is edited and allows a retry', fakeAsync(() => {
    create();
    authService.forgotPassword.and.returnValues(
      throwError(() => new HttpErrorResponse({ status: 500 })),
      of(undefined)
    );
    type('jane@example.com');
    submit();

    type('jane.doe@example.com');
    expect(shownError()).toBeNull();
    submit();

    expect(authService.forgotPassword.calls.mostRecent().args).toEqual(['jane.doe@example.com']);
    expect(el().querySelector('.forgot-password-card__success')).not.toBeNull();
  }));

  it('goes back to the login page from the confirmation', fakeAsync(() => {
    create();
    authService.forgotPassword.and.returnValue(of(undefined));
    type('jane@example.com');
    submit();

    el().querySelector<HTMLButtonElement>('.forgot-password-card__success button')!.click();

    expect(navigate).toHaveBeenCalledOnceWith(['/login']);
  }));

  it('links back to the login page from the form', fakeAsync(() => {
    create();
    const link = Array.from(el().querySelectorAll('a')).find(a => a.textContent?.includes('Back to login'));
    expect(link?.getAttribute('href')).toBe('/login');
  }));
});
