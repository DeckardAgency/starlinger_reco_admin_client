import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { LoggerService } from '@core/services/logger.service';
import { NotFoundComponent } from './not-found.component';

describe('NotFoundComponent', () => {
  let fixture: ComponentFixture<NotFoundComponent>;
  let navigate: jasmine.Spy;
  let roles: string[] | null;

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function clickBack(): void {
    el().querySelector<HTMLButtonElement>('.not-found__btn')!.click();
  }

  beforeEach(() => {
    roles = null;
    const authService = {
      // Mirrors AuthService.hasRole for the current test user; null means nobody is signed in.
      hasRole: (role: string) => !!roles && roles.includes(role)
    };
    TestBed.configureTestingModule({
      imports: [NotFoundComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authService },
        { provide: LoggerService, useValue: jasmine.createSpyObj('LoggerService', ['debug', 'info', 'warn', 'error']) }
      ]
    });
    fixture = TestBed.createComponent(NotFoundComponent);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.detectChanges();
  });

  it('shows the 404 code, the title and the explanation', () => {
    expect(el().querySelector('.not-found__code')!.textContent!.trim()).toBe('404');
    expect(el().querySelector('.not-found__title')!.textContent!.trim()).toBe('Page not found');
    expect(el().querySelector('.not-found__description')!.textContent!.trim())
      .toBe('The page you are looking for does not exist or another error occurred.');
  });

  it('labels the button "Back to Dashboard"', () => {
    expect(el().querySelector('.not-found__btn')!.textContent!.trim()).toBe('Back to Dashboard');
  });

  it('does not navigate until the button is clicked', () => {
    expect(navigate).not.toHaveBeenCalled();
  });

  it('sends an admin to the admin dashboard', () => {
    roles = ['ROLE_USER', 'ROLE_ADMIN'];

    clickBack();

    expect(navigate).toHaveBeenCalledOnceWith(['/admin/dashboard']);
  });

  it('sends a signed-in user without the admin role to the login page', () => {
    roles = ['ROLE_USER', 'ROLE_CLIENT_ADMIN'];

    clickBack();

    expect(navigate).toHaveBeenCalledOnceWith(['/login']);
  });

  it('sends a visitor who is not signed in to the login page', () => {
    roles = null;

    clickBack();

    expect(navigate).toHaveBeenCalledOnceWith(['/login']);
  });
});
