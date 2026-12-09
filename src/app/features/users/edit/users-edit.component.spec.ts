import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { UsersEditComponent } from './users-edit.component';
import { AuthService } from '@core/auth/auth.service';
import { PASSWORD_POLICY_MESSAGE } from '@core/auth/password-policy';
import { LoggerService } from '@core/services/logger.service';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { environment } from '@env/environment';

/**
 * The user form creates accounts (directly, or by invitation when no password is given)
 * and edits existing ones. A password change on the logged-in admin's own account also
 * needs the current password.
 */
describe('UsersEditComponent', () => {
  const usersUrl = `${environment.apiBaseUrl}${environment.apiPath}/users`;
  const invitationsUrl = `${environment.apiBaseUrl}${environment.apiPath}/user_invitations`;
  const clientsUrl = `${environment.apiBaseUrl}${environment.apiPath}/clients`;

  /** Answers the form's request for the company named by ?clientId. */
  function answerCompany(id = '7', company: object = { id: 7, name: 'Acme GmbH', code: 'ACME' }): void {
    httpMock.expectOne(`${clientsUrl}/${id}`).flush(company);
    fixture.detectChanges();
  }
  const LIST_URL = '/admin/users/list';
  const STRONG_PASSWORD = 'Str0ngPassw0rd';

  let fixture: ComponentFixture<UsersEditComponent>;
  let httpMock: HttpTestingController;
  let router: Router;
  let navigateByUrl: jasmine.Spy;
  let navigate: jasmine.Spy;
  let toast: jasmine.SpyObj<ToastService>;

  interface SetupOptions {
    /** Route id; omitted for the "new user" route. */
    id?: string;
    query?: Record<string, string>;
    /** Id of the logged-in admin. */
    meId?: number;
  }

  function setup(options: SetupOptions = {}): void {
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);
    const logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['error', 'warn', 'info', 'debug']);

    TestBed.configureTestingModule({
      imports: [UsersEditComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            params: of(options.id ? { id: options.id } : {}),
            queryParamMap: of(convertToParamMap(options.query ?? {}))
          }
        },
        { provide: AuthService, useValue: { getCurrentUser: () => ({ id: options.meId ?? 1 }) } },
        { provide: ToastService, useValue: toast },
        { provide: LoggerService, useValue: logger }
      ]
    });

    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    navigateByUrl = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    navigate = spyOn(router, 'navigate').and.resolveTo(true);

    fixture = TestBed.createComponent(UsersEditComponent);
    fixture.detectChanges();
  }

  const apiUser = {
    id: 5,
    firstName: 'Ada',
    lastName: 'Lovelace',
    username: 'ada',
    email: 'ada@example.com',
    roles: ['ROLE_CLIENT_ADMIN', 'ROLE_USER']
  };

  /** Opens the edit route for user 5 and answers the load request. */
  function setupEdit(user: Record<string, unknown> = apiUser, options: SetupOptions = {}): void {
    setup({ id: '5', ...options });
    httpMock.expectOne(`${usersUrl}/5`).flush(user);
    fixture.detectChanges();
  }

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function input(placeholder: string): HTMLInputElement {
    const el = root().querySelector<HTMLInputElement>(`input[placeholder="${placeholder}"]`);
    if (!el) throw new Error(`No input with placeholder "${placeholder}"`);
    return el;
  }

  function type(placeholder: string, value: string): void {
    const el = input(placeholder);
    el.value = value;
    el.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function fieldLabels(): string[] {
    return Array.from(root().querySelectorAll('.ui-form-field__label'))
      .map(label => (label.textContent ?? '').replace('*', '').trim());
  }

  /** Inline error shown under the form field with the given label, or '' when none. */
  function fieldError(label: string): string {
    const field = Array.from(root().querySelectorAll('ui-form-field')).find(f =>
      (f.querySelector('.ui-form-field__label')?.textContent ?? '').replace('*', '').trim() === label
    );
    if (!field) throw new Error(`No form field labelled "${label}"`);
    return (field.querySelector('.ui-form-field__error')?.textContent ?? '').trim();
  }

  function headerButton(label: string): HTMLButtonElement {
    const button = Array.from(root().querySelectorAll<HTMLButtonElement>('.detail-header button'))
      .find(b => (b.textContent ?? '').trim() === label);
    if (!button) throw new Error(`No header button "${label}"`);
    return button;
  }

  function click(button: HTMLElement): void {
    button.click();
    fixture.detectChanges();
  }

  function save(): void {
    click(headerButton('Save'));
  }

  function saveAndContinue(): void {
    click(headerButton('Save and continue'));
  }

  function roleItem(name: string): HTMLElement {
    const item = Array.from(root().querySelectorAll<HTMLElement>('.role-item'))
      .find(i => (i.querySelector('.role-item__name')?.textContent ?? '').trim() === `Role: ${name}`);
    if (!item) throw new Error(`No role "${name}"`);
    return item;
  }

  function selectedRoles(): string[] {
    return Array.from(root().querySelectorAll<HTMLElement>('.role-item--selected .role-item__name'))
      .map(n => (n.textContent ?? '').trim().replace('Role: ', ''));
  }

  function fillRequired(): void {
    type('Enter first name', 'Grace');
    type('Enter last name', 'Hopper');
    type('Enter email', 'grace@example.com');
    click(roleItem('Client'));
  }

  function fillPasswords(password = STRONG_PASSWORD, repeat = password): void {
    type('Enter password', password);
    type('Repeat password', repeat);
  }

  function fail(req: TestRequest, status: number, body: object = {}): void {
    req.flush(body, { status, statusText: 'Error' });
    fixture.detectChanges();
  }

  afterEach(() => httpMock.verify());

  describe('new user', () => {
    it('renders an empty form without loading anything', () => {
      setup();

      expect(root().querySelector('.detail-header__title')?.textContent).toContain('Add user');
      expect(input('Enter first name').value).toBe('');
      expect(input('Enter email').value).toBe('');
      expect(input('Enter password').value).toBe('');
      expect(fieldLabels()).not.toContain('Current password');
      expect(root().querySelectorAll('.ui-form-field__error').length).toBe(0);
    });

    it('offers all five roles', () => {
      setup();

      const names = Array.from(root().querySelectorAll('.role-item__name')).map(n => (n.textContent ?? '').trim());
      expect(names).toEqual(['Role: Admin', 'Role: Client Admin', 'Role: Client', 'Role: Agent', 'Role: Finance']);
    });

    it('marks only the clicked role as selected', () => {
      setup();

      click(roleItem('Finance'));
      expect(selectedRoles()).toEqual(['Finance']);

      click(roleItem('Agent'));
      expect(selectedRoles()).toEqual(['Agent']);
    });

    describe('role choice', () => {
      function fillWithoutRole(): void {
        type('Enter first name', 'Grace');
        type('Enter last name', 'Hopper');
        type('Enter email', 'grace@example.com');
      }

      function roleError(): string {
        return (root().querySelector('.role-error')?.textContent ?? '').trim();
      }

      it('shows no role error before a save was attempted', () => {
        setup();
        fillWithoutRole();

        expect(roleError()).toBe('');
      });

      it('sends neither an invitation nor a user while no role is chosen', () => {
        setup();
        fillWithoutRole();

        save();

        httpMock.expectNone(invitationsUrl);
        httpMock.expectNone(usersUrl);
        expect(roleError()).toBe('Choose a role');
        expect(root().querySelector('.role-error')?.getAttribute('role')).toBe('alert');
      });

      it('does not create a user with a password while no role is chosen', () => {
        setup();
        fillWithoutRole();
        fillPasswords();

        saveAndContinue();

        httpMock.expectNone(usersUrl);
        expect(roleError()).toBe('Choose a role');
      });

      it('clears the error and sends exactly the chosen role', () => {
        setup();
        fillWithoutRole();
        save();

        click(roleItem('Agent'));
        expect(roleError()).toBe('');
        save();

        const req = httpMock.expectOne(invitationsUrl);
        expect(req.request.body.roles).toEqual(['ROLE_USER_CLIENT_AGENT']);
        req.flush({ id: 1 });
      });
    });

    describe('without a password', () => {
      it('sends a single invitation and creates no user directly', () => {
        setup();
        fillRequired();

        save();

        const req = httpMock.expectOne(invitationsUrl);
        expect(req.request.method).toBe('POST');
        expect(req.request.headers.get('Content-Type')).toBe('application/ld+json');
        expect(req.request.body).toEqual({
          email: 'grace@example.com',
          firstName: 'Grace',
          lastName: 'Hopper',
          roles: ['ROLE_CLIENT']
        });
        httpMock.expectNone(usersUrl);
        req.flush({ id: 1 });
      });

      it('confirms the invitation and returns to the list', () => {
        setup();
        fillRequired();

        save();
        httpMock.expectOne(invitationsUrl).flush({ id: 1 });

        expect(toast.success).toHaveBeenCalledOnceWith('Invitation email sent to grace@example.com');
        expect(navigateByUrl).toHaveBeenCalledOnceWith(LIST_URL);
      });

      it('assigns the company given by the referring page', () => {
        setup({ query: { clientId: '7' } });
        answerCompany();
        fillRequired();

        save();

        const req = httpMock.expectOne(invitationsUrl);
        expect(req.request.body.client).toBe('/api/v1/clients/7');
        req.flush({ id: 1 });
      });

      it('shows the company from the link by name before anything is saved', () => {
        setup({ query: { clientId: '7' } });
        answerCompany();

        const notice = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="preset-company"]');
        expect(notice?.textContent).toContain('Acme GmbH');
        expect(notice?.textContent).toContain('ACME');
      });

      it('creates the user without a company once the admin removes the one from the link', () => {
        setup({ query: { clientId: '7' } });
        answerCompany();
        ((fixture.nativeElement as HTMLElement).querySelector('.company-notice__remove') as HTMLButtonElement).click();
        fixture.detectChanges();
        fillRequired();

        save();

        const req = httpMock.expectOne(invitationsUrl);
        expect('client' in req.request.body).toBeFalse();
        req.flush({ id: 1 });
      });

      it('ignores a company id that is not a number and says so', () => {
        setup({ query: { clientId: '7 OR 1=1' } });
        fillRequired();

        httpMock.expectNone(req => req.url.startsWith(clientsUrl));
        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="preset-company-error"]')).not.toBeNull();
        save();

        const req = httpMock.expectOne(invitationsUrl);
        expect('client' in req.request.body).toBeFalse();
        req.flush({ id: 1 });
      });

      it('attaches no company when the one from the link cannot be loaded', () => {
        setup({ query: { clientId: '999' } });
        httpMock.expectOne(`${clientsUrl}/999`).flush(null, { status: 404, statusText: 'Not Found' });
        fixture.detectChanges();
        fillRequired();

        save();

        const req = httpMock.expectOne(invitationsUrl);
        expect('client' in req.request.body).toBeFalse();
        req.flush({ id: 1 });
      });

      it('sends the same single invitation from "Save and continue"', () => {
        setup();
        fillRequired();

        saveAndContinue();

        const req = httpMock.expectOne(invitationsUrl);
        expect(req.request.body.email).toBe('grace@example.com');
        req.flush({ id: 1 });
        expect(navigateByUrl).toHaveBeenCalledOnceWith(LIST_URL);
        expect(navigate).not.toHaveBeenCalled();
      });

      it('reports the backend reason and stays on the form when the invitation fails', () => {
        setup();
        fillRequired();

        save();
        fail(httpMock.expectOne(invitationsUrl), 422, { detail: 'email: This value is already used.' });

        expect(toast.error).toHaveBeenCalledOnceWith('Failed to send invitation: email: This value is already used.');
        expect(toast.success).not.toHaveBeenCalled();
        expect(navigateByUrl).not.toHaveBeenCalled();
        expect(headerButton('Save').disabled).toBeFalse();
      });

      it('reports an unknown error when the failed invitation carries no detail', () => {
        setup();
        fillRequired();

        save();
        fail(httpMock.expectOne(invitationsUrl), 500);

        expect(toast.error).toHaveBeenCalledOnceWith('Failed to send invitation: Unknown error');
      });
    });

    describe('with a password', () => {
      it('creates the user directly and sends no invitation', () => {
        setup();
        fillRequired();
        fillPasswords();

        save();

        const req = httpMock.expectOne(usersUrl);
        expect(req.request.method).toBe('POST');
        expect(req.request.headers.get('Content-Type')).toBe('application/ld+json');
        expect(req.request.body).toEqual({
          firstName: 'Grace',
          lastName: 'Hopper',
          email: 'grace@example.com',
          username: null,
          roles: ['ROLE_CLIENT'],
          plainPassword: STRONG_PASSWORD
        });
        httpMock.expectNone(invitationsUrl);
        req.flush({ id: 42 });

        expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
        expect(navigateByUrl).toHaveBeenCalledOnceWith(LIST_URL);
      });

      it('sends the trimmed username', () => {
        setup();
        fillRequired();
        fillPasswords();
        type('Enter username', '  ghopper  ');

        save();

        const req = httpMock.expectOne(usersUrl);
        expect(req.request.body.username).toBe('ghopper');
        req.flush({ id: 42 });
      });

      it('sends a blank username as null', () => {
        setup();
        fillRequired();
        fillPasswords();
        type('Enter username', '   ');

        save();

        const req = httpMock.expectOne(usersUrl);
        expect(req.request.body.username).toBeNull();
        req.flush({ id: 42 });
      });

      it('assigns the company given by the referring page', () => {
        setup({ query: { clientId: '7' } });
        answerCompany();
        fillRequired();
        fillPasswords();

        save();

        const req = httpMock.expectOne(usersUrl);
        expect(req.request.body.client).toBe('/api/v1/clients/7');
        req.flush({ id: 42 });
      });

      it('opens the created user after "Save and continue"', () => {
        setup();
        fillRequired();
        fillPasswords();

        saveAndContinue();
        const req = httpMock.expectOne(usersUrl);
        expect(req.request.method).toBe('POST');
        expect(req.request.body.plainPassword).toBe(STRONG_PASSWORD);
        req.flush({ id: 42 });

        expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
        expect(navigate).toHaveBeenCalledOnceWith(['/admin/users', 42, 'edit'], { queryParams: {} });
        expect(navigateByUrl).not.toHaveBeenCalled();
      });

      it('keeps the referring page when opening the created user', () => {
        setup({ query: { returnTo: '/admin/clients/7/edit', clientId: '7' } });
        answerCompany();
        fillRequired();
        fillPasswords();

        saveAndContinue();
        const req = httpMock.expectOne(usersUrl);
        expect(req.request.body.client).toBe('/api/v1/clients/7');
        req.flush({ id: 42 });

        expect(navigate).toHaveBeenCalledOnceWith(
          ['/admin/users', 42, 'edit'],
          { queryParams: { returnTo: '/admin/clients/7/edit' } }
        );
      });
    });

    describe('role sent to the API', () => {
      const cases: Array<[string, string]> = [
        ['Admin', 'ROLE_ADMIN'],
        ['Client Admin', 'ROLE_CLIENT_ADMIN'],
        ['Client', 'ROLE_CLIENT'],
        ['Agent', 'ROLE_USER_CLIENT_AGENT'],
        ['Finance', 'ROLE_FINANCE']
      ];

      for (const [name, apiRole] of cases) {
        // Finance cannot sign in and is never invited (see "finance" below).
        if (apiRole !== 'ROLE_FINANCE') {
          it(`invites a ${name} with ${apiRole}`, () => {
            setup();
            fillRequired();
            click(roleItem(name));

            save();

            const req = httpMock.expectOne(invitationsUrl);
            expect(req.request.body.roles).toEqual([apiRole]);
            req.flush({ id: 1 });
          });
        }

        it(`creates a ${name} with ${apiRole}`, () => {
          setup();
          fillRequired();
          fillPasswords();
          click(roleItem(name));

          save();

          const req = httpMock.expectOne(usersUrl);
          expect(req.request.body.roles).toEqual([apiRole]);
          req.flush({ id: 42 });
        });
      }
    });

    describe('finance', () => {
      it('creates the account directly, without a password and without an invitation', () => {
        setup();
        fillRequired();
        click(roleItem('Finance'));

        save();

        httpMock.expectNone(invitationsUrl);
        const req = httpMock.expectOne(usersUrl);
        expect(req.request.body).toEqual({
          firstName: 'Grace',
          lastName: 'Hopper',
          email: 'grace@example.com',
          username: null,
          roles: ['ROLE_FINANCE']
        });
        req.flush({ id: 42 });
        expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      });

      it('shows no password fields but says why', () => {
        setup();
        fillRequired();
        fillPasswords();

        click(roleItem('Finance'));

        expect(root().querySelector('input[placeholder="Enter password"]')).toBeNull();
        expect(root().querySelector('[data-testid="finance-no-password"]')?.textContent)
          .toContain('cannot sign in');
      });

      it('drops a password typed before Finance was chosen', () => {
        setup();
        fillRequired();
        fillPasswords();
        click(roleItem('Finance'));

        saveAndContinue();

        const req = httpMock.expectOne(usersUrl);
        expect(req.request.body.plainPassword).toBeUndefined();
        req.flush({ id: 42 });
      });
    });

    describe('validation', () => {
      it('shows no errors before a field is touched', () => {
        setup();
        type('Enter first name', 'Grace');

        expect(fieldError('First name')).toBe('');
        expect(fieldError('Last name')).toBe('');
        expect(fieldError('Email')).toBe('');
      });

      it('shows the required-field errors on save and sends nothing', () => {
        setup();

        save();

        expect(fieldError('First name')).toBe('First name is required');
        expect(fieldError('Last name')).toBe('Last name is required');
        expect(fieldError('Email')).toBe('Email is required');
        httpMock.expectNone(() => true);
        expect(navigateByUrl).not.toHaveBeenCalled();
      });

      it('blocks "Save and continue" in the same way', () => {
        setup();

        saveAndContinue();

        expect(fieldError('First name')).toBe('First name is required');
        httpMock.expectNone(() => true);
      });

      it('treats whitespace-only names as missing', () => {
        setup();
        fillRequired();
        type('Enter first name', '   ');

        save();

        expect(fieldError('First name')).toBe('First name is required');
        httpMock.expectNone(() => true);
      });

      it('rejects a malformed email as soon as it is typed', () => {
        setup();
        fillRequired();

        type('Enter email', 'not-an-email');
        expect(fieldError('Email')).toBe('Invalid email format');

        save();
        httpMock.expectNone(() => true);
      });

      it('shows the password policy inline for a weak password and sends nothing', () => {
        setup();
        fillRequired();

        for (const weak of ['Short1', 'alllowercase1', 'ALLUPPERCASE1', 'NoDigitsHere']) {
          fillPasswords(weak);
          expect(fieldError('Password')).withContext(weak).toBe(PASSWORD_POLICY_MESSAGE);
        }

        save();
        httpMock.expectNone(() => true);
      });

      it('clears the policy error once the password satisfies it', () => {
        setup();
        fillRequired();

        fillPasswords('weak');
        expect(fieldError('Password')).toBe(PASSWORD_POLICY_MESSAGE);

        fillPasswords(STRONG_PASSWORD);
        expect(fieldError('Password')).toBe('');
      });

      it('rejects a repeat password that does not match', () => {
        setup();
        fillRequired();

        fillPasswords(STRONG_PASSWORD, 'Str0ngPassw0rd-typo');
        expect(fieldError('Repeat password')).toBe('Passwords do not match');

        save();
        httpMock.expectNone(() => true);
      });

      it('requires the repeat password when a password is set', () => {
        setup();
        fillRequired();
        type('Enter password', STRONG_PASSWORD);

        save();

        expect(fieldError('Repeat password')).toBe('Passwords do not match');
        httpMock.expectNone(() => true);
      });

      it('never asks a new user for a current password', () => {
        setup({ meId: 1 });
        fillRequired();
        fillPasswords();

        save();

        const req = httpMock.expectOne(usersUrl);
        expect(req.request.body.currentPassword).toBeUndefined();
        req.flush({ id: 42 });
      });
    });

    it('toggles the visibility of the password fields', () => {
      setup();

      expect(input('Enter password').type).toBe('password');
      expect(input('Repeat password').type).toBe('password');

      const toggles = root().querySelectorAll<HTMLButtonElement>('.input-icon-btn');
      click(toggles[0]);
      expect(input('Enter password').type).toBe('text');
      expect(input('Repeat password').type).toBe('password');

      click(toggles[1]);
      expect(input('Repeat password').type).toBe('text');

      click(toggles[0]);
      expect(input('Enter password').type).toBe('password');
    });
  });

  describe('loading an existing user', () => {
    it('requests the user and shows a loading message meanwhile', () => {
      setup({ id: '5' });

      expect(root().querySelector('.loading-message')?.textContent).toContain('Loading user');
      expect(root().querySelector('input[placeholder="Enter first name"]')).toBeNull();

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.get('Accept')).toBe('application/ld+json');
      req.flush(apiUser);
      fixture.detectChanges();

      expect(root().querySelector('.loading-message')).toBeNull();
    });

    it('populates the form', () => {
      setupEdit();

      expect(root().querySelector('.detail-header__title')?.textContent).toContain('Edit user');
      expect(input('Enter first name').value).toBe('Ada');
      expect(input('Enter last name').value).toBe('Lovelace');
      expect(input('Enter username').value).toBe('ada');
      expect(input('Enter email').value).toBe('ada@example.com');
      expect(input('Enter password').value).toBe('');
      expect(input('Repeat password').value).toBe('');
      expect(selectedRoles()).toEqual(['Client Admin']);
      expect(root().querySelector('.notice--warning')).toBeNull();
    });

    const roleCases: Array<[string[], string]> = [
      [['ROLE_ADMIN', 'ROLE_USER'], 'Admin'],
      [['ROLE_ADMIN', 'ROLE_CLIENT_ADMIN', 'ROLE_CLIENT'], 'Admin'],
      [['ROLE_CLIENT_ADMIN', 'ROLE_CLIENT'], 'Client Admin'],
      [['ROLE_CLIENT', 'ROLE_USER'], 'Client'],
      [['ROLE_USER_CLIENT_AGENT', 'ROLE_USER'], 'Agent'],
      [['ROLE_CLIENT', 'ROLE_USER_CLIENT_AGENT'], 'Agent'],
      [['ROLE_FINANCE', 'ROLE_USER'], 'Finance']
    ];

    for (const [roles, expected] of roleCases) {
      it(`selects ${expected} for ${roles.join(' + ')}`, () => {
        setupEdit({ ...apiUser, roles });

        expect(selectedRoles()).toEqual([expected]);
      });
    }

    it('keeps the agent role through an open-and-save round trip', () => {
      setupEdit({ ...apiUser, roles: ['ROLE_CLIENT', 'ROLE_USER_CLIENT_AGENT', 'ROLE_USER'] });

      save();

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect(req.request.body.roles).toEqual(['ROLE_USER_CLIENT_AGENT']);
      req.flush(apiUser);
    });

    it('warns when the user holds no functional role', () => {
      setupEdit({ ...apiUser, roles: ['ROLE_USER'] });

      expect(root().querySelector('.notice--warning')?.textContent).toContain('This user has no role.');
    });

    it('fills missing optional fields with empty values', () => {
      setupEdit({ id: 5, email: 'ada@example.com', firstName: 'Ada', lastName: 'Lovelace', roles: ['ROLE_CLIENT'] });

      expect(input('Enter username').value).toBe('');
    });

    it('shows an error with a way back instead of the form when the load fails', () => {
      setup({ id: '5' });

      fail(httpMock.expectOne(`${usersUrl}/5`), 500);

      expect((root().querySelector('.error-message')?.textContent ?? '').trim()).not.toBe('');
      expect(root().querySelector('.loading-message')).toBeNull();
      expect(root().querySelector('input[placeholder="Enter first name"]')).toBeNull();

      const back = Array.from(root().querySelectorAll<HTMLButtonElement>('.page-content button'))
        .find(b => (b.textContent ?? '').trim() === 'Back to users');
      expect(back).toBeDefined();
      click(back!);
      expect(navigateByUrl).toHaveBeenCalledOnceWith(LIST_URL);
    });

    it('does not show the raw HTTP failure text to the admin when the load fails', () => {
      setup({ id: '5' });

      fail(httpMock.expectOne(`${usersUrl}/5`), 404, { detail: 'Not Found' });

      const message = root().querySelector('.error-message')?.textContent ?? '';
      expect(message).not.toContain('Http failure response');
      expect(message).not.toContain(usersUrl);
      expect(message).toBe('The user was not found.');
    });

    it('keeps the save buttons disabled after a failed load and loads the user again on Retry', () => {
      setup({ id: '5' });
      fail(httpMock.expectOne(`${usersUrl}/5`), 500);

      expect(root().querySelector('.error-message')?.textContent).toBe('The user could not be loaded.');
      expect(headerButton('Save').disabled).toBeTrue();
      expect(headerButton('Save and continue').disabled).toBeTrue();
      fixture.componentInstance.onSave();
      httpMock.expectNone(request => request.method !== 'GET');

      const retry = Array.from(root().querySelectorAll<HTMLButtonElement>('.page-content button'))
        .find(b => (b.textContent ?? '').trim() === 'Retry');
      click(retry!);
      httpMock.expectOne(`${usersUrl}/5`).flush({ id: 5, email: 'ada@example.com', firstName: 'Ada', lastName: 'Lovelace', roles: ['ROLE_CLIENT'] });
      fixture.detectChanges();

      expect(root().querySelector('.error-message')).toBeNull();
      expect(input('Enter first name').value).toBe('Ada');
      expect(headerButton('Save').disabled).toBeFalse();
    });

    it('reports a missing user when the API answers with an empty body', () => {
      setup({ id: '5' });

      httpMock.expectOne(`${usersUrl}/5`).flush(null);
      fixture.detectChanges();

      expect(root().querySelector('.error-message')?.textContent).toContain('User not found');
    });
  });

  describe('editing another user', () => {
    it('does not ask for the current password', () => {
      setupEdit(apiUser, { meId: 1 });

      expect(fieldLabels()).not.toContain('Current password');
      expect(fieldLabels()).toContain('Password');
    });

    it('switches the account off with the Active switch, which keeps its history', () => {
      setupEdit();
      const toggle = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="user-active"]');
      expect(toggle).not.toBeNull();
      fixture.componentInstance.setActive(false);

      save();

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect(req.request.body.isActive).toBeFalse();
      req.flush({ ...apiUser, isActive: false });
    });

    it('patches the user without any password field when the password is left empty', () => {
      setupEdit();
      type('Enter first name', 'Augusta');

      save();

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.headers.get('Content-Type')).toBe('application/merge-patch+json');
      expect(req.request.body).toEqual({
        firstName: 'Augusta',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        username: 'ada',
        roles: ['ROLE_CLIENT_ADMIN'],
        isActive: true
      });
      httpMock.expectNone(invitationsUrl);
      req.flush(apiUser);

      expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(navigateByUrl).toHaveBeenCalledOnceWith(LIST_URL);
    });

    it('sends the new password without a current password', () => {
      setupEdit(apiUser, { meId: 1 });
      fillPasswords();

      save();

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect(req.request.body.plainPassword).toBe(STRONG_PASSWORD);
      expect('currentPassword' in req.request.body).toBeFalse();
      req.flush(apiUser);
    });

    it('applies the password policy to the new password', () => {
      setupEdit();
      fillPasswords('lowercase-only-9!');

      save();

      expect(fieldError('Password')).toBe(PASSWORD_POLICY_MESSAGE);
      httpMock.expectNone(() => true);
    });

    it('sends the changed role', () => {
      setupEdit();
      click(roleItem('Finance'));

      save();

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect(req.request.body.roles).toEqual(['ROLE_FINANCE']);
      req.flush(apiUser);
    });

    it('clears the username with null when it is emptied', () => {
      setupEdit();
      type('Enter username', '');

      save();

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect(req.request.body.username).toBeNull();
      req.flush(apiUser);
    });

    it('does not load or reassign the company from a clientId query parameter', () => {
      setupEdit(apiUser, { query: { clientId: '7' } });

      save();

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect('client' in req.request.body).toBeFalse();
      req.flush(apiUser);
    });
  });

  describe('editing your own account', () => {
    function setupSelf(): void {
      setupEdit(apiUser, { meId: 5 });
    }

    it('shows the current password field and labels the password as new', () => {
      setupSelf();

      expect(fieldLabels()).toContain('Current password');
      expect(fieldLabels()).toContain('New password');
    });

    it('saves profile changes without a current password when the password is unchanged', () => {
      setupSelf();
      type('Enter last name', 'King');

      save();

      expect(fieldError('Current password')).toBe('');
      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect('plainPassword' in req.request.body).toBeFalse();
      expect('currentPassword' in req.request.body).toBeFalse();
      req.flush(apiUser);
    });

    it('requires the current password to change the password', () => {
      setupSelf();
      fillPasswords();

      save();

      expect(fieldError('Current password')).toBe('Enter your current password to change it');
      httpMock.expectNone(() => true);
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('sends the current password together with the new one', () => {
      setupSelf();
      type('Enter current password', 'Old-Passw0rd');
      fillPasswords();

      save();

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body.plainPassword).toBe(STRONG_PASSWORD);
      expect(req.request.body.currentPassword).toBe('Old-Passw0rd');
      req.flush(apiUser);
    });

    it('does not send a typed current password when no new password is set', () => {
      setupSelf();
      type('Enter current password', 'Old-Passw0rd');

      save();

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect('currentPassword' in req.request.body).toBeFalse();
      req.flush(apiUser);
    });

    it('shows a rejected current password under its field', () => {
      setupSelf();
      type('Enter current password', 'Wrong-Passw0rd');
      fillPasswords();

      save();
      fail(httpMock.expectOne(`${usersUrl}/5`), 422, {
        violations: [{ propertyPath: 'currentPassword', message: 'The current password is incorrect.' }]
      });

      expect(fieldError('Current password')).toBe('The current password is incorrect.');
      expect(navigateByUrl).not.toHaveBeenCalled();
    });
  });

  describe('save failures', () => {
    it('maps 422 violations to their fields and stays on the form', () => {
      setupEdit();
      fillPasswords();

      save();
      fail(httpMock.expectOne(`${usersUrl}/5`), 422, {
        detail: 'email: This email is already in use.',
        violations: [
          { propertyPath: 'email', message: 'This email is already in use.' },
          { propertyPath: 'firstName', message: 'First name is too long.' },
          { propertyPath: 'lastName', message: 'Last name is too long.' },
          { propertyPath: 'plainPassword', message: 'This password has been leaked.' }
        ]
      });

      expect(fieldError('Email')).toBe('This email is already in use.');
      expect(fieldError('First name')).toBe('First name is too long.');
      expect(fieldError('Last name')).toBe('Last name is too long.');
      expect(fieldError('Password')).toBe('This password has been leaked.');
      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save user: please check the highlighted fields');
      expect(toast.success).not.toHaveBeenCalled();
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(headerButton('Save').disabled).toBeFalse();
    });

    it('shows the first message when a field has several violations', () => {
      setupEdit();

      save();
      fail(httpMock.expectOne(`${usersUrl}/5`), 422, {
        violations: [
          { propertyPath: 'email', message: 'First problem.' },
          { propertyPath: 'email', message: 'Second problem.' }
        ]
      });

      expect(fieldError('Email')).toBe('First problem.');
    });

    it('drops the backend error of a field once that field is edited', () => {
      setupEdit();

      save();
      fail(httpMock.expectOne(`${usersUrl}/5`), 422, {
        violations: [
          { propertyPath: 'email', message: 'This email is already in use.' },
          { propertyPath: 'firstName', message: 'First name is too long.' }
        ]
      });

      type('Enter email', 'ada.new@example.com');

      expect(fieldError('Email')).toBe('');
      expect(fieldError('First name')).toBe('First name is too long.');
    });

    it('replaces earlier backend errors with those of the next attempt', () => {
      setupEdit();

      save();
      fail(httpMock.expectOne(`${usersUrl}/5`), 422, {
        violations: [{ propertyPath: 'email', message: 'This email is already in use.' }]
      });
      save();
      fail(httpMock.expectOne(`${usersUrl}/5`), 422, {
        violations: [{ propertyPath: 'firstName', message: 'First name is too long.' }]
      });

      expect(fieldError('Email')).toBe('');
      expect(fieldError('First name')).toBe('First name is too long.');
    });

    it('reports violations on fields without an inline slot through the toast detail', () => {
      setupEdit();

      save();
      fail(httpMock.expectOne(`${usersUrl}/5`), 422, {
        detail: 'roles: The user needs a role.',
        violations: [{ propertyPath: 'roles', message: 'The user needs a role.' }]
      });

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save user: roles: The user needs a role.');
      expect(root().querySelectorAll('.ui-form-field__error').length).toBe(0);
    });

    it('reports the backend detail of a non-validation failure', () => {
      setupEdit();

      save();
      fail(httpMock.expectOne(`${usersUrl}/5`), 403, { detail: 'Access Denied.' });

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save user: Access Denied.');
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('falls back to a generic message when the failure carries no detail', () => {
      setupEdit();

      save();
      fail(httpMock.expectOne(`${usersUrl}/5`), 500);

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save user');
    });

    it('does not treat violations of a non-422 response as field errors', () => {
      setupEdit();

      save();
      fail(httpMock.expectOne(`${usersUrl}/5`), 500, {
        violations: [{ propertyPath: 'email', message: 'Should not be shown.' }]
      });

      expect(fieldError('Email')).toBe('');
      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save user');
    });

    it('maps violations when creating a user', () => {
      setup();
      fillRequired();
      fillPasswords();

      save();
      fail(httpMock.expectOne(usersUrl), 422, {
        violations: [{ propertyPath: 'plainPassword', message: 'This password has been leaked.' }]
      });

      expect(fieldError('Password')).toBe('This password has been leaked.');
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('keeps the typed passwords after a failed save so the admin can retry', () => {
      setupEdit();
      fillPasswords();

      saveAndContinue();
      fail(httpMock.expectOne(`${usersUrl}/5`), 500);

      expect(input('Enter password').value).toBe(STRONG_PASSWORD);
      expect(input('Repeat password').value).toBe(STRONG_PASSWORD);
    });
  });

  describe('"Save and continue" on an existing user', () => {
    it('stays on the form and clears the password fields', () => {
      setupEdit(apiUser, { meId: 5 });
      type('Enter current password', 'Old-Passw0rd');
      fillPasswords();

      saveAndContinue();
      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body.plainPassword).toBe(STRONG_PASSWORD);
      req.flush(apiUser);
      fixture.detectChanges();

      expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(input('Enter current password').value).toBe('');
      expect(input('Enter password').value).toBe('');
      expect(input('Repeat password').value).toBe('');
      expect(root().querySelectorAll('.ui-form-field__error').length).toBe(0);
    });

    it('does not resend the password on the next save', () => {
      setupEdit();
      fillPasswords();

      saveAndContinue();
      httpMock.expectOne(`${usersUrl}/5`).flush(apiUser);
      fixture.detectChanges();
      save();

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect('plainPassword' in req.request.body).toBeFalse();
      req.flush(apiUser);
    });

    it('clears backend field errors after a successful retry', () => {
      setupEdit();

      saveAndContinue();
      fail(httpMock.expectOne(`${usersUrl}/5`), 422, {
        violations: [{ propertyPath: 'firstName', message: 'First name is too long.' }]
      });
      expect(fieldError('First name')).toBe('First name is too long.');

      saveAndContinue();
      httpMock.expectOne(`${usersUrl}/5`).flush(apiUser);
      fixture.detectChanges();

      expect(fieldError('First name')).toBe('');
    });
  });

  describe('while a save is in flight', () => {
    it('disables the save buttons until the response arrives', () => {
      setupEdit();

      save();

      expect(headerButton('Save').disabled).toBeTrue();
      expect(headerButton('Save and continue').disabled).toBeTrue();

      httpMock.expectOne(`${usersUrl}/5`).flush(apiUser);
      fixture.detectChanges();

      expect(headerButton('Save').disabled).toBeFalse();
      expect(headerButton('Save and continue').disabled).toBeFalse();
    });

    it('ignores a second save request', () => {
      setupEdit();

      fixture.componentInstance.onSave();
      fixture.componentInstance.onSave();
      fixture.componentInstance.onSaveAndContinue();

      expect(httpMock.match(`${usersUrl}/5`).length).toBe(1);
    });
  });

  describe('leaving the form', () => {
    function backButton(): HTMLButtonElement {
      return root().querySelector<HTMLButtonElement>('.detail-header__left button')!;
    }

    it('goes back to the list without saving', () => {
      setup();
      fillRequired();

      click(backButton());

      expect(navigateByUrl).toHaveBeenCalledOnceWith(LIST_URL);
      httpMock.expectNone(() => true);
    });

    it('goes back to the referring admin page when one is given', () => {
      setup({ query: { returnTo: '/admin/clients/7/edit' } });

      click(backButton());

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/clients/7/edit');
    });

    it('returns to the referring admin page after a save', () => {
      setupEdit(apiUser, { query: { returnTo: '/admin/clients/7/edit' } });

      save();
      httpMock.expectOne(`${usersUrl}/5`).flush(apiUser);

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/clients/7/edit');
    });

    it('returns to the referring admin page after an invitation', () => {
      setup({ query: { returnTo: '/admin/clients/7/edit' } });
      fillRequired();

      save();
      httpMock.expectOne(invitationsUrl).flush({ id: 1 });

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/admin/clients/7/edit');
    });

    for (const target of ['https://evil.example/admin/', '//evil.example/admin/', '/login', 'admin/users']) {
      it(`ignores the return target "${target}" and uses the list`, () => {
        setup({ query: { returnTo: target } });

        click(backButton());

        expect(navigateByUrl).toHaveBeenCalledOnceWith(LIST_URL);
      });
    }

    it('saves from the mobile footer as well', () => {
      setupEdit();

      const primary = root().querySelector<HTMLButtonElement>('.mobile-footer__btn--primary')!;
      click(primary);

      const req = httpMock.expectOne(`${usersUrl}/5`);
      expect(req.request.method).toBe('PATCH');
      req.flush(apiUser);
      expect(navigateByUrl).toHaveBeenCalledOnceWith(LIST_URL);
    });

    it('saves and stays from the mobile footer secondary button', () => {
      setupEdit();

      const secondary = root().querySelector<HTMLButtonElement>('.mobile-footer__btn--secondary')!;
      click(secondary);

      httpMock.expectOne(`${usersUrl}/5`).flush(apiUser);
      expect(navigateByUrl).not.toHaveBeenCalled();
    });
  });
});
