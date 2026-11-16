import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Subject, of, throwError } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { LoggerService } from '@services/logger.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let authService: jasmine.SpyObj<AuthService>;
  let router: Router;
  let navigate: jasmine.Spy;

  const admin = { id: 1, email: 'admin@example.com', roles: ['ROLE_USER', 'ROLE_ADMIN'] };
  const NO_ACCESS = 'This account does not have access to the admin area.';

  function create(queryParams: Record<string, string> = {}): void {
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: AuthService, useValue: authService },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } } },
        { provide: LoggerService, useValue: { createLogger: () => ({ error: () => {}, warn: () => {} }) } }
      ]
    });
    router = TestBed.inject(Router);
    navigate = spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function type(name: 'username' | 'password', value: string): void {
    const input = el().querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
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
    return el().querySelector('.login-card__error')?.textContent?.trim() ?? null;
  }

  beforeEach(() => {
    authService = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'getCurrentUser', 'login', 'logout']);
    authService.isAuthenticated.and.returnValue(false);
    authService.getCurrentUser.and.returnValue(null);
  });

  describe('reason given by a redirect', () => {
    const cases: Array<[string, string]> = [
      ['no-access', NO_ACCESS],
      ['idle', 'You were logged out due to inactivity. Please log in again.'],
      ['archived', 'Your company account has been archived. Please contact support for assistance.']
    ];
    for (const [reason, message] of cases) {
      it(`explains "${reason}"`, fakeAsync(() => {
        create({ reason });
        expect(shownError()).toBe(message);
      }));
    }

    it('shows nothing without a reason', fakeAsync(() => {
      create();
      expect(shownError()).toBeNull();
    }));

    it('shows nothing for a reason it does not know, so the URL cannot inject text', fakeAsync(() => {
      create({ reason: 'Your password expired, call 555-0100' });
      expect(shownError()).toBeNull();
    }));

    it('removes the message once the user starts typing', fakeAsync(() => {
      create({ reason: 'idle' });
      type('username', 'a');
      expect(shownError()).toBeNull();
    }));
  });

  describe('submitting', () => {
    it('asks for both fields and sends nothing when one is missing', fakeAsync(() => {
      create();
      submit();
      expect(shownError()).toBe('Please enter both email and password');

      type('username', 'admin@example.com');
      submit();
      expect(shownError()).toBe('Please enter both email and password');
      expect(authService.login).not.toHaveBeenCalled();
    }));

    it('logs in with what was typed and takes an admin to the dashboard', fakeAsync(() => {
      create();
      authService.login.and.callFake(() => {
        authService.getCurrentUser.and.returnValue(admin as any);
        return of(true);
      });
      type('username', 'admin@example.com');
      type('password', 'Secret123');

      submit();

      expect(authService.login).toHaveBeenCalledOnceWith('admin@example.com', 'Secret123');
      expect(navigate).toHaveBeenCalledOnceWith(['/admin/dashboard']);
      expect(authService.logout).not.toHaveBeenCalled();
      expect(shownError()).toBeNull();
    }));

    it('disables the button while the login is in flight and enables it afterwards', fakeAsync(() => {
      create();
      const pending = new Subject<boolean>();
      authService.login.and.returnValue(pending);
      type('username', 'admin@example.com');
      type('password', 'Secret123');

      submit();
      expect(submitButton().disabled).toBeTrue();

      pending.error(new HttpErrorResponse({ status: 401 }));
      fixture.detectChanges();
      expect(submitButton().disabled).toBeFalse();
    }));

    for (const roles of [['ROLE_USER', 'ROLE_CLIENT'], ['ROLE_USER', 'ROLE_CLIENT_ADMIN'], ['ROLE_USER', 'ROLE_FINANCE'], []]) {
      it(`rejects a user with the roles [${roles.join(', ')}] and ends the session`, fakeAsync(() => {
        create();
        authService.login.and.callFake(() => {
          authService.getCurrentUser.and.returnValue({ id: 2, email: 'shop@example.com', roles } as any);
          return of(true);
        });
        type('username', 'shop@example.com');
        type('password', 'Secret123');

        submit();

        expect(authService.logout).toHaveBeenCalledTimes(1);
        expect(navigate).not.toHaveBeenCalled();
        expect(shownError()).toBe(NO_ACCESS);
      }));
    }

    it('reports wrong credentials on a 401 whatever the response body says', fakeAsync(() => {
      create();
      authService.login.and.returnValue(throwError(() => new HttpErrorResponse({
        status: 401, error: { detail: 'User "x@example.com" not found' }
      })));
      type('username', 'x@example.com');
      type('password', 'wrong');

      submit();

      expect(shownError()).toBe('Invalid email or password');
      expect(navigate).not.toHaveBeenCalled();
    }));

    it('shows the problem detail of other API errors', fakeAsync(() => {
      create();
      authService.login.and.returnValue(throwError(() => new HttpErrorResponse({
        status: 429, error: { detail: 'Too many login attempts, please try again in 5 minutes.' }
      })));
      type('username', 'x@example.com');
      type('password', 'wrong');

      submit();

      expect(shownError()).toBe('Too many login attempts, please try again in 5 minutes.');
    }));

    it('shows the message of an error raised by the auth service', fakeAsync(() => {
      create();
      authService.login.and.returnValue(throwError(() =>
        new Error('Your company account has been archived. Please contact support for assistance.')));
      type('username', 'x@example.com');
      type('password', 'Secret123');

      submit();

      expect(shownError()).toBe('Your company account has been archived. Please contact support for assistance.');
    }));

    it('falls back to a generic message when the error says nothing', fakeAsync(() => {
      create();
      authService.login.and.returnValue(throwError(() => ({})));
      type('username', 'x@example.com');
      type('password', 'Secret123');

      submit();

      expect(shownError()).toBe('An error occurred. Please try again.');
    }));

    it('clears a login error when the password is edited', fakeAsync(() => {
      create();
      authService.login.and.returnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
      type('username', 'x@example.com');
      type('password', 'wrong');
      submit();
      expect(shownError()).toBe('Invalid email or password');

      type('password', 'wrong2');

      expect(shownError()).toBeNull();
    }));
  });

  describe('opened with an existing session', () => {
    it('sends an admin straight to the dashboard', fakeAsync(() => {
      authService.isAuthenticated.and.returnValue(true);
      authService.getCurrentUser.and.returnValue(admin as any);

      create();

      expect(navigate).toHaveBeenCalledOnceWith(['/admin/dashboard']);
      expect(authService.logout).not.toHaveBeenCalled();
    }));

    it('ends the session of anyone else and says why', fakeAsync(() => {
      authService.isAuthenticated.and.returnValue(true);
      authService.getCurrentUser.and.returnValue({ id: 2, email: 'shop@example.com', roles: ['ROLE_CLIENT'] } as any);

      create();

      expect(authService.logout).toHaveBeenCalledTimes(1);
      expect(navigate).not.toHaveBeenCalled();
      expect(shownError()).toBe(NO_ACCESS);
    }));
  });

  it('hides the password by default and reveals it on request', fakeAsync(() => {
    create();
    const input = el().querySelector<HTMLInputElement>('input[name="password"]')!;
    expect(input.type).toBe('password');

    el().querySelector<HTMLButtonElement>('.ui-input__password-toggle')!.click();
    fixture.detectChanges();

    expect(input.type).toBe('text');
  }));

  it('links to the password reset page', fakeAsync(() => {
    create();
    const link = Array.from(el().querySelectorAll('a')).find(a => a.textContent?.includes('Reset password'));
    expect(link?.getAttribute('href')).toBe('/forgot-password');
  }));
});
