import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';

import { UsersListComponent } from './users-list.component';
import { AlertService } from '@services/alert.service';
import { ColumnSettingsService } from '@core/services/column-settings.service';
import { LoggerService } from '@core/services/logger.service';
import { ColumnDefinition } from '@shared/components/column-selector/column-selector.component';
import { environment } from '@env/environment';

/**
 * The users list loads one page of users plus a separate count of accounts without a
 * functional role. Search, filters, sorting and paging are all applied by the API.
 */
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';

describe('UsersListComponent', () => {
  const usersUrl = `${environment.apiBaseUrl}${environment.apiPath}/users`;
  const exportUrl = `${environment.apiBaseUrl}/api/users/export/excel`;
  const COLUMNS_KEY = 'users';

  let fixture: ComponentFixture<UsersListComponent>;
  let httpMock: HttpTestingController;
  let navigate: jasmine.Spy;
  let alert: jasmine.SpyObj<AlertService>;
  let logger: jasmine.SpyObj<LoggerService>;
  let toastError: jasmine.Spy;

  const ada = { id: 3, firstName: 'Ada', lastName: 'Lovelace', username: 'ada', email: 'ada@example.com', roles: ['ROLE_ADMIN', 'ROLE_USER'] };
  const grace = { id: 4, firstName: 'Grace', lastName: 'Hopper', email: 'grace@example.com', roles: ['ROLE_CLIENT', 'ROLE_USER'] };
  const linus = { id: 9, firstName: 'Linus', lastName: 'Pending', email: 'linus@example.com', roles: ['ROLE_USER'] };

  function collection(member: object[], totalItems = member.length): object {
    return { member, totalItems };
  }

  /** The page request of the list (30 items per page). */
  function listRequest(): TestRequest {
    return httpMock.expectOne(r => r.url === usersUrl && r.params.get('itemsPerPage') === '30');
  }

  /** The one-item request that only counts the users without a role. */
  function noRoleCountRequest(): TestRequest {
    return httpMock.expectOne(r => r.url === usersUrl && r.params.get('itemsPerPage') === '1');
  }

  function create(): void {
    fixture = TestBed.createComponent(UsersListComponent);
    fixture.detectChanges();
  }

  /** Creates the list and answers both initial requests. */
  function init(member: object[] = [ada, grace], totalItems = member.length, noRoleCount = 0): void {
    create();
    noRoleCountRequest().flush(collection([], noRoleCount));
    answerList(member, totalItems);
  }

  function answerList(member: object[], totalItems = member.length): TestRequest {
    const req = listRequest();
    req.flush(collection(member, totalItems));
    fixture.detectChanges();
    return req;
  }

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function headers(): string[] {
    // The actions column has an empty header.
    return Array.from(root().querySelectorAll('.data-table__header-text'))
      .map(h => (h.textContent ?? '').trim())
      .filter(text => text !== '');
  }

  function headerCell(label: string): HTMLElement {
    const cell = Array.from(root().querySelectorAll<HTMLElement>('th.data-table__header-cell'))
      .find(th => (th.textContent ?? '').trim() === label);
    if (!cell) throw new Error(`No header "${label}"`);
    return cell;
  }

  function rows(): HTMLElement[] {
    return Array.from(root().querySelectorAll<HTMLElement>('tbody tr.data-table__row'));
  }

  /** Cell texts of a row without the checkbox and actions cells. */
  function rowTexts(row: HTMLElement): string[] {
    return Array.from(row.querySelectorAll('td')).slice(1, -1).map(td => (td.textContent ?? '').trim());
  }

  function click(el: HTMLElement): void {
    el.click();
    fixture.detectChanges();
  }

  function rowAction(rowIndex: number, label: string): void {
    click(rows()[rowIndex].querySelector<HTMLElement>('.actions-trigger')!);
    const item = Array.from(root().querySelectorAll<HTMLElement>('.dropdown-menu__item'))
      .find(b => (b.textContent ?? '').trim() === label);
    if (!item) throw new Error(`No row action "${label}"`);
    click(item);
  }

  function selects(): HTMLSelectElement[] {
    return Array.from(root().querySelectorAll<HTMLSelectElement>('.filter-select'));
  }

  function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function search(term: string): void {
    const field = root().querySelector<HTMLInputElement>('.search-input__field')!;
    field.value = term;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function changePage(page: number): void {
    fixture.debugElement.query(By.css('ui-table-footer')).triggerEventHandler('pageChange', page);
    fixture.detectChanges();
  }

  beforeEach(() => {
    localStorage.clear();
    alert = jasmine.createSpyObj<AlertService>('AlertService', ['confirm', 'error']);
    logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['error', 'warn', 'info', 'debug']);

    TestBed.configureTestingModule({
      imports: [UsersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AlertService, useValue: alert },
        { provide: LoggerService, useValue: logger }
      ]
    });

    httpMock = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    toastError = spyOn(TestBed.inject(ToastService), 'error').and.returnValue('toast-id');
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('initial load', () => {
    it('requests the first page of 30 users without any filter', () => {
      create();
      noRoleCountRequest().flush(collection([]));

      const req = listRequest();
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.get('Accept')).toBe('application/ld+json');
      expect(req.request.params.keys().sort()).toEqual(['itemsPerPage', 'page']);
      expect(req.request.params.get('page')).toBe('1');
      req.flush(collection([]));
    });

    it('shows a loading message until the page arrives', () => {
      create();
      noRoleCountRequest().flush(collection([]));

      expect(root().querySelector('.table-container')?.textContent).toContain('Loading users');
      expect(rows().length).toBe(0);

      answerList([ada]);

      expect(root().querySelector('.table-container')?.textContent).not.toContain('Loading users');
      expect(rows().length).toBe(1);
    });

    it('renders one row per user with id, name, email, username, role and last login', () => {
      init([ada, grace]);

      expect(headers()).toEqual(['id', 'Name', 'Email', 'Username', 'Role', 'Last login']);
      expect(rows().length).toBe(2);
      expect(rowTexts(rows()[0])).toEqual(['3', 'Ada Lovelace', 'ada@example.com', 'ada', 'Admin', '-']);
      expect(rowTexts(rows()[1])).toEqual(['4', 'Grace Hopper', 'grace@example.com', '', 'Client', '-']);
    });

    it('shows when the user last logged in', () => {
      init([{ ...ada, lastLoginAt: '2026-12-01T09:05:00' }]);

      expect(rowTexts(rows()[0])[5]).toBe('01.12.2026 09:05');
    });

    it('shows the total and the visible range', () => {
      init([ada, grace], 65);

      expect(root().querySelector('.list-header__count')?.textContent?.trim()).toBe('65');
      expect(root().querySelector('.table-footer__info')?.textContent?.trim()).toBe('Showing 1 to 30 from 65 results');
      expect(root().querySelector('ui-pagination')).not.toBeNull();
    });

    it('shows no pager when everything fits on one page', () => {
      init([ada, grace], 2);

      expect(root().querySelector('.table-footer__info')?.textContent?.trim()).toBe('Showing 1 to 2 from 2 results');
      expect(root().querySelector('ui-pagination')).toBeNull();
    });

    it('shows an empty state when there are no users', () => {
      init([], 0);

      expect(root().querySelector('.empty-state')?.textContent).toContain('No users found');
      expect(root().querySelector('ui-data-table')).toBeNull();
      expect(root().querySelector('.table-footer__info')?.textContent?.trim()).toBe('');
    });

    it('stops loading and shows a load error instead of "no users" when the request fails', () => {
      create();
      noRoleCountRequest().flush(collection([]));

      listRequest().flush({}, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(root().querySelector('.table-container')?.textContent).not.toContain('Loading users');
      expect(root().querySelector('ui-load-error .load-error__message')?.textContent).toBe('The users could not be loaded.');
      expect(root().querySelector('.empty-state')).toBeNull();
      expect(root().querySelectorAll('tbody tr:not(.data-table__row--empty)').length).toBe(0);
      expect(root().querySelector('.list-header__count')?.textContent?.trim()).toBe('0');
      expect(logger.error).toHaveBeenCalled();
    });

    it('loads the users again from the Retry button of the load error', () => {
      create();
      noRoleCountRequest().flush(collection([]));
      listRequest().flush({}, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      click(root().querySelector<HTMLElement>('ui-load-error .load-error__retry')!);
      listRequest().flush(collection([ada, grace]));
      fixture.detectChanges();

      expect(root().querySelector('ui-load-error')).toBeNull();
      expect(rows().length).toBe(2);
    });

    it('keeps working after a failed request', () => {
      create();
      noRoleCountRequest().flush(collection([]));
      listRequest().flush({}, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      changePage(1);
      answerList([ada]);

      expect(rows().length).toBe(1);
    });
  });

  describe('role column', () => {
    const cases: Array<[string[], string]> = [
      [['ROLE_ADMIN', 'ROLE_CLIENT_ADMIN', 'ROLE_CLIENT'], 'Admin'],
      [['ROLE_CLIENT_ADMIN', 'ROLE_CLIENT'], 'Client Admin'],
      [['ROLE_USER_CLIENT_AGENT', 'ROLE_CLIENT'], 'Agent'],
      [['ROLE_FINANCE', 'ROLE_CLIENT'], 'Finance'],
      [['ROLE_FINANCE', 'ROLE_USER'], 'Finance'],
      [['ROLE_CLIENT', 'ROLE_USER'], 'Client']
    ];

    for (const [roles, label] of cases) {
      it(`shows ${label} for ${roles.join(' + ')}`, () => {
        init([{ ...ada, roles }]);

        expect(rowTexts(rows()[0])[4]).toBe(label);
        expect(rows()[0].querySelector('ui-badge')).toBeNull();
      });
    }

    for (const roles of [['ROLE_USER'], []]) {
      it(`flags a user with roles [${roles.join(', ')}] with a "No role" badge`, () => {
        init([{ ...linus, roles }]);

        const badge = rows()[0].querySelector('ui-badge');
        expect(badge?.textContent?.trim()).toBe('No role');
      });
    }
  });

  describe('users without a role notice', () => {
    it('counts them with a separate one-item request', () => {
      create();

      const req = noRoleCountRequest();
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('hasRole')).toBe('false');
      req.flush(collection([linus], 3));
      listRequest().flush(collection([]));
    });

    it('is hidden when every user has a role', () => {
      init([ada], 1, 0);

      expect(root().querySelector('.notice')).toBeNull();
    });

    it('uses the singular for one user', () => {
      init([ada], 1, 1);

      expect(root().querySelector('.notice')?.textContent).toContain('1 user has no role.');
    });

    it('uses the plural for several users', () => {
      init([ada], 1, 3);

      expect(root().querySelector('.notice')?.textContent).toContain('3 users have no role.');
    });

    it('filters the list to those users from "Show them" and then hides itself', () => {
      init([ada, grace], 2, 1);

      click(root().querySelector<HTMLElement>('.notice__action')!);

      const req = listRequest();
      expect(req.request.params.get('hasRole')).toBe('false');
      expect(req.request.params.has('roles')).toBeFalse();
      expect(req.request.params.get('page')).toBe('1');
      req.flush(collection([linus]));
      fixture.detectChanges();

      expect(root().querySelector('.notice')).toBeNull();
      expect(rowTexts(rows()[0])[1]).toBe('Linus Pending');
    });
  });

  describe('pagination', () => {
    it('requests the chosen page and updates the visible range', () => {
      init([ada, grace], 65);

      changePage(3);

      const req = listRequest();
      expect(req.request.params.get('page')).toBe('3');
      expect(req.request.params.get('itemsPerPage')).toBe('30');
      req.flush(collection([linus], 65));
      fixture.detectChanges();

      expect(root().querySelector('.table-footer__info')?.textContent?.trim()).toBe('Showing 61 to 65 from 65 results');
      expect(rows().length).toBe(1);
    });

    it('requests the page chosen in the pager', () => {
      init([ada, grace], 65);

      const pageTwo = Array.from(root().querySelectorAll<HTMLElement>('.ui-pagination__page'))
        .find(b => (b.textContent ?? '').trim() === '2');
      click(pageTwo!);

      const req = listRequest();
      expect(req.request.params.get('page')).toBe('2');
      req.flush(collection([ada], 65));
    });

    it('keeps the active filters, search and sort when changing the page', fakeAsync(() => {
      init([ada, grace], 65);
      tick();
      choose(selects()[1], 'ROLE_CLIENT');
      answerList([ada, grace], 65);
      click(headerCell('Email'));
      answerList([ada, grace], 65);

      changePage(2);

      const req = listRequest();
      expect(req.request.params.get('page')).toBe('2');
      expect(req.request.params.get('roles')).toBe('ROLE_CLIENT');
      expect(req.request.params.get('order[email]')).toBe('asc');
      req.flush(collection([ada], 65));
    }));

    it('cancels the pending request when a newer one starts', () => {
      init([ada, grace], 65);

      changePage(2);
      const stale = listRequest();
      changePage(3);

      expect(stale.cancelled).toBeTrue();
      const req = listRequest();
      expect(req.request.params.get('page')).toBe('3');
      req.flush(collection([linus], 65));
      fixture.detectChanges();
      expect(rowTexts(rows()[0])[1]).toBe('Linus Pending');
    });
  });

  describe('sorting', () => {
    for (const [label, field] of [['id', 'id'], ['Email', 'email'], ['Username', 'username']]) {
      it(`sorts by ${field} ascending on the first click on "${label}"`, () => {
        init();

        click(headerCell(label));

        const req = listRequest();
        expect(req.request.params.get(`order[${field}]`)).toBe('asc');
        req.flush(collection([ada]));
      });
    }

    it('switches to descending on the second click and removes the sort on the third', () => {
      init();

      click(headerCell('Email'));
      answerList([ada, grace]);
      click(headerCell('Email'));

      const second = answerList([ada, grace]);
      expect(second.request.params.get('order[email]')).toBe('desc');

      click(headerCell('Email'));

      const third = answerList([ada, grace]);
      expect(third.request.params.keys().some(k => k.startsWith('order['))).toBeFalse();
    });

    it('sorts by one column at a time', () => {
      init();

      click(headerCell('Email'));
      answerList([ada, grace]);
      click(headerCell('Username'));

      const req = answerList([ada, grace]);
      expect(req.request.params.get('order[username]')).toBe('asc');
      expect(req.request.params.has('order[email]')).toBeFalse();
    });

    it('goes back to the first page when the sort changes', () => {
      init([ada, grace], 65);
      changePage(2);
      answerList([ada, grace], 65);

      click(headerCell('Email'));

      const req = answerList([ada, grace], 65);
      expect(req.request.params.get('page')).toBe('1');
    });

    it('does not sort by the role column', () => {
      init();

      click(headerCell('Role'));

      httpMock.expectNone(usersUrl);
      expect(rows().length).toBe(2);
    });

    it('sorts by a property the API can order by when "Name" is clicked', () => {
      init();

      click(headerCell('Name'));

      const req = listRequest();
      expect(req.request.params.has('order[name]')).toBeFalse();
      expect(req.request.params.get('order[firstName]') ?? req.request.params.get('order[lastName]')).toBe('asc');
      req.flush(collection([ada]));
    });
  });

  describe('search', () => {
    it('sends the trimmed term after 300 ms and goes back to the first page', fakeAsync(() => {
      init([ada, grace], 65);
      changePage(2);
      answerList([ada, grace], 65);

      search('  lovelace ');
      tick(299);
      httpMock.expectNone(usersUrl);
      tick(1);

      const req = listRequest();
      expect(req.request.params.get('search')).toBe('lovelace');
      expect(req.request.params.get('page')).toBe('1');
      req.flush(collection([ada]));
      fixture.detectChanges();

      expect(rows().length).toBe(1);
    }));

    it('sends one request for a burst of keystrokes', fakeAsync(() => {
      init();

      search('l');
      tick(100);
      search('lo');
      tick(100);
      search('lov');
      tick(300);

      const req = listRequest();
      expect(req.request.params.get('search')).toBe('lov');
      req.flush(collection([ada]));
    }));

    it('does not reload when the term is unchanged', fakeAsync(() => {
      init();

      search('ada');
      tick(300);
      answerList([ada]);
      search('ada');
      tick(300);

      httpMock.expectNone(usersUrl);
      expect(rows().length).toBe(1);
    }));

    it('drops the search parameter when the field is cleared', fakeAsync(() => {
      init();
      search('ada');
      tick(300);
      answerList([ada]);

      search('');
      tick(300);

      const req = listRequest();
      expect(req.request.params.has('search')).toBeFalse();
      req.flush(collection([ada, grace]));
    }));

    it('keeps the term in the search field after the reload', fakeAsync(() => {
      init();

      search('ada');
      tick(300);
      answerList([ada]);

      expect(root().querySelector<HTMLInputElement>('.search-input__field')!.value).toBe('ada');
    }));
  });

  describe('filters', () => {
    it('offers the company and role options', fakeAsync(() => {
      init();
      tick();
      fixture.detectChanges();

      const [company, role] = selects();
      expect(Array.from(company.options).map(o => o.text.trim())).toEqual(['All Users', 'With Company', 'Without Company']);
      expect(Array.from(role.options).map(o => o.text.trim()))
        .toEqual(['All Roles', 'Admin', 'Client Admin', 'Client', 'Agent', 'Finance', 'No role']);
      expect(company.value).toBe('all');
      expect(role.value).toBe('all');
    }));

    it('filters to users with a company', fakeAsync(() => {
      init([ada, grace], 65);
      tick();
      changePage(2);
      answerList([ada, grace], 65);

      choose(selects()[0], 'yes');

      const req = listRequest();
      expect(req.request.params.get('hasClient')).toBe('true');
      expect(req.request.params.get('page')).toBe('1');
      req.flush(collection([ada]));
    }));

    it('filters to users without a company', fakeAsync(() => {
      init();
      tick();

      choose(selects()[0], 'no');

      const req = listRequest();
      expect(req.request.params.get('hasClient')).toBe('false');
      req.flush(collection([ada]));
    }));

    it('removes the company filter again', fakeAsync(() => {
      init();
      tick();
      choose(selects()[0], 'yes');
      answerList([ada]);

      choose(selects()[0], 'all');

      const req = listRequest();
      expect(req.request.params.has('hasClient')).toBeFalse();
      req.flush(collection([ada, grace]));
    }));

    const roleValues = ['ROLE_ADMIN', 'ROLE_CLIENT_ADMIN', 'ROLE_CLIENT', 'ROLE_USER_CLIENT_AGENT', 'ROLE_FINANCE'];
    for (const value of roleValues) {
      it(`filters by ${value}`, fakeAsync(() => {
        init([ada, grace], 65);
        tick();
        changePage(2);
        answerList([ada, grace], 65);

        choose(selects()[1], value);

        const req = listRequest();
        expect(req.request.params.get('roles')).toBe(value);
        expect(req.request.params.has('hasRole')).toBeFalse();
        expect(req.request.params.get('page')).toBe('1');
        req.flush(collection([ada]));
      }));
    }

    it('asks for users without a functional role for "No role"', fakeAsync(() => {
      init();
      tick();

      choose(selects()[1], 'none');

      const req = listRequest();
      expect(req.request.params.get('hasRole')).toBe('false');
      expect(req.request.params.has('roles')).toBeFalse();
      req.flush(collection([linus]));
    }));

    it('removes the role filter again', fakeAsync(() => {
      init();
      tick();
      choose(selects()[1], 'ROLE_FINANCE');
      answerList([ada]);

      choose(selects()[1], 'all');

      const req = listRequest();
      expect(req.request.params.has('roles')).toBeFalse();
      expect(req.request.params.has('hasRole')).toBeFalse();
      req.flush(collection([ada, grace]));
    }));

    it('combines both filters with the search term', fakeAsync(() => {
      init();
      tick();
      choose(selects()[0], 'yes');
      answerList([ada]);
      choose(selects()[1], 'ROLE_CLIENT');
      answerList([ada]);

      search('grace');
      tick(300);

      const req = listRequest();
      expect(req.request.params.get('hasClient')).toBe('true');
      expect(req.request.params.get('roles')).toBe('ROLE_CLIENT');
      expect(req.request.params.get('search')).toBe('grace');
      req.flush(collection([grace]));
    }));
  });

  describe('row actions', () => {
    it('offers Edit, Deactivate and Delete for an active user', () => {
      init();

      click(rows()[0].querySelector<HTMLElement>('.actions-trigger')!);

      const labels = Array.from(root().querySelectorAll('.dropdown-menu__item')).map(b => (b.textContent ?? '').trim());
      expect(labels).toEqual(['Edit', 'Deactivate', 'Delete']);
    });

    it('deactivates a user with a PATCH of isActive and loads the list again', () => {
      init();
      const component = fixture.componentInstance;
      const user = component.users()[0];

      component.onActionClick({ action: { id: 'deactivate', label: 'Deactivate' }, row: user });

      const req = httpMock.expectOne(r => r.method === 'PATCH' && r.url.endsWith(`/users/${user.id}`));
      expect(req.request.body).toEqual({ isActive: false });
      req.flush({});
      answerList([{ ...ada, isActive: false }, grace]);
    });

    it('offers Activate instead of Deactivate for an inactive user', () => {
      init();
      const user = { ...fixture.componentInstance.users()[0], isActive: false };

      expect(fixture.componentInstance.rowActions(user).map(a => a.label)).toEqual(['Edit', 'Activate', 'Delete']);
    });

    it('opens one row menu at a time', () => {
      init();

      click(rows()[0].querySelector<HTMLElement>('.actions-trigger')!);
      click(rows()[1].querySelector<HTMLElement>('.actions-trigger')!);

      expect(root().querySelectorAll('.dropdown-menu').length).toBe(1);
      expect(rows()[1].querySelector('.dropdown-menu')).not.toBeNull();
    });

    it('opens the edit form of the user', () => {
      init();

      rowAction(1, 'Edit');

      expect(navigate).toHaveBeenCalledOnceWith(['/admin/users', 4, 'edit']);
      expect(root().querySelector('.dropdown-menu')).toBeNull();
    });

    it('asks for confirmation naming the user before deleting', fakeAsync(() => {
      alert.confirm.and.resolveTo(false);
      init();

      rowAction(0, 'Delete');
      tick();

      expect(alert.confirm).toHaveBeenCalledTimes(1);
      expect(alert.confirm.calls.mostRecent().args[0]).toContain('Ada Lovelace');
    }));

    it('sends nothing when the confirmation is declined', fakeAsync(() => {
      alert.confirm.and.resolveTo(false);
      init();

      rowAction(0, 'Delete');
      tick();
      fixture.detectChanges();

      httpMock.expectNone(() => true);
      expect(rows().length).toBe(2);
      expect(root().querySelector('.dropdown-menu')).toBeNull();
    }));

    it('deletes the user and reloads the current page once confirmed', fakeAsync(() => {
      alert.confirm.and.resolveTo(true);
      init([ada, grace], 65);
      changePage(2);
      answerList([ada, grace], 65);

      rowAction(0, 'Delete');
      tick();

      const del = httpMock.expectOne(`${usersUrl}/3`);
      expect(del.request.method).toBe('DELETE');
      httpMock.expectNone(r => r.method === 'GET');
      del.flush(null, { status: 204, statusText: 'No Content' });

      const reload = listRequest();
      expect(reload.request.params.get('page')).toBe('2');
      reload.flush(collection([grace], 64));
      fixture.detectChanges();

      expect(rows().length).toBe(1);
      expect(rowTexts(rows()[0])[1]).toBe('Grace Hopper');
      expect(root().querySelector('.list-header__count')?.textContent?.trim()).toBe('64');
    }));

    it('keeps the list and does not reload when the delete fails', fakeAsync(() => {
      alert.confirm.and.resolveTo(true);
      init();

      rowAction(0, 'Delete');
      tick();
      httpMock.expectOne(`${usersUrl}/3`).flush({ detail: 'Conflict' }, { status: 409, statusText: 'Conflict' });
      fixture.detectChanges();

      httpMock.expectNone(usersUrl);
      expect(rows().length).toBe(2);
      expect(logger.error).toHaveBeenCalled();
    }));

    it('tells the admin when the delete fails', fakeAsync(() => {
      alert.confirm.and.resolveTo(true);
      init();

      rowAction(0, 'Delete');
      tick();
      httpMock.expectOne(`${usersUrl}/3`).flush({ detail: 'Conflict' }, { status: 409, statusText: 'Conflict' });

      expect(toastError).toHaveBeenCalledOnceWith('Failed to delete user: Conflict');
    }));
  });

  describe('adding a user', () => {
    it('opens the new user form from the header button', () => {
      init();

      const add = Array.from(root().querySelectorAll<HTMLElement>('.list-header button'))
        .find(b => (b.textContent ?? '').trim() === 'Add user');
      click(add!);

      expect(navigate).toHaveBeenCalledOnceWith(['/admin/users/new']);
    });

    it('opens the new user form from the mobile footer', () => {
      init();

      click(root().querySelector<HTMLElement>('.mobile-footer__btn--primary')!);

      expect(navigate).toHaveBeenCalledOnceWith(['/admin/users/new']);
    });
  });

  describe('column visibility', () => {
    const defaults: ColumnDefinition[] = [
      { key: 'id', label: 'Id', visible: true, locked: true },
      { key: 'name', label: 'Name', visible: true, locked: true },
      { key: 'email', label: 'Email', visible: true },
      { key: 'username', label: 'Username', visible: true },
      { key: 'role', label: 'Role', visible: true },
      { key: 'lastLoginAt', label: 'Last login', visible: true }
    ];

    function savedVisibility(): Record<string, boolean> {
      const columns = TestBed.inject(ColumnSettingsService).loadColumns(COLUMNS_KEY, defaults);
      return Object.fromEntries(columns.map(c => [c.key, c.visible]));
    }

    function openSelector(): void {
      click(root().querySelector<HTMLElement>('.column-selector__trigger')!);
    }

    function columnCheckbox(label: string): HTMLInputElement {
      const item = Array.from(root().querySelectorAll<HTMLElement>('.column-selector__item'))
        .find(i => (i.querySelector('.column-selector__label')?.textContent ?? '').trim() === label);
      if (!item) throw new Error(`No column option "${label}"`);
      return item.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    }

    function toggleColumn(label: string): void {
      columnCheckbox(label).dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }

    it('hides the columns saved as hidden', () => {
      TestBed.inject(ColumnSettingsService).saveColumns(
        COLUMNS_KEY,
        defaults.map(c => (c.key === 'email' || c.key === 'role' ? { ...c, visible: false } : c))
      );

      init([ada]);

      expect(headers()).toEqual(['id', 'Name', 'Username', 'Last login']);
      expect(rowTexts(rows()[0])).toEqual(['3', 'Ada Lovelace', 'ada', '-']);
    });

    it('lists the columns with id and name locked', () => {
      init();
      openSelector();

      const labels = Array.from(root().querySelectorAll('.column-selector__label')).map(l => (l.textContent ?? '').trim());
      expect(labels).toEqual(['Id', 'Name', 'Email', 'Username', 'Role', 'Last login']);
      expect(columnCheckbox('Id').disabled).toBeTrue();
      expect(columnCheckbox('Name').disabled).toBeTrue();
      expect(columnCheckbox('Email').disabled).toBeFalse();
    });

    it('hides a column and saves the choice', () => {
      init();
      openSelector();

      toggleColumn('Username');

      expect(headers()).toEqual(['id', 'Name', 'Email', 'Role', 'Last login']);
      expect(savedVisibility()).toEqual({ id: true, name: true, email: true, username: false, role: true, lastLoginAt: true });
    });

    it('shows a hidden column again and saves the choice', () => {
      init();
      openSelector();
      toggleColumn('Username');

      toggleColumn('Username');

      expect(headers()).toEqual(['id', 'Name', 'Email', 'Username', 'Role', 'Last login']);
      expect(savedVisibility()['username']).toBeTrue();
    });

    it('restores the saved choice the next time the list is opened', () => {
      init();
      openSelector();
      toggleColumn('Email');
      fixture.destroy();

      init();

      expect(headers()).toEqual(['id', 'Name', 'Username', 'Role', 'Last login']);
    });

    it('does not reload the users when columns change', () => {
      init();
      openSelector();

      toggleColumn('Email');

      httpMock.expectNone(usersUrl);
      expect(rows().length).toBe(2);
    });
  });

  describe('row selection', () => {
    function checkedCount(): number {
      return root().querySelectorAll('tbody ui-icon[name="checkbox-checked"], tbody ui-icon[ng-reflect-name="checkbox-checked"]').length;
    }

    it('selects and deselects a single row', () => {
      init();
      const users = (): boolean[] => fixture.componentInstance.users().map(u => !!u.selected);

      click(rows()[0].querySelector<HTMLElement>('.checkbox-btn')!);
      expect(users()).toEqual([true, false]);

      click(rows()[0].querySelector<HTMLElement>('.checkbox-btn')!);
      expect(users()).toEqual([false, false]);
      expect(checkedCount()).toBe(0);
    });

    it('selects all rows and none from the header menu', () => {
      init();
      const users = (): boolean[] => fixture.componentInstance.users().map(u => !!u.selected);
      const headerMenu = (label: string): void => {
        click(root().querySelector<HTMLElement>('thead .checkbox-btn')!);
        const item = Array.from(root().querySelectorAll<HTMLElement>('.header-dropdown__item'))
          .find(b => (b.textContent ?? '').trim() === label);
        click(item!);
      };

      headerMenu('Select all');
      expect(users()).toEqual([true, true]);

      headerMenu('None');
      expect(users()).toEqual([false, false]);
    });
  });

  describe('export', () => {
    function exportButton(): HTMLElement {
      // The export button is the icon-only header button that carries the export icon.
      const button = Array.from(root().querySelectorAll<HTMLElement>('.list-header button.btn--icon'))
        .find(b => b.querySelector('ui-icon[name="export"], ui-icon[ng-reflect-name="export"]'));
      return button ?? root().querySelector<HTMLElement>('.list-header button.btn--icon')!;
    }

    it('downloads the Excel export as a dated file', () => {
      const createUrl = spyOn(window.URL, 'createObjectURL').and.returnValue('blob:users');
      const revokeUrl = spyOn(window.URL, 'revokeObjectURL');
      let downloadName = '';
      const anchorClick = spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
        downloadName = this.download;
      });
      init();

      click(exportButton());

      const req = httpMock.expectOne(r => r.url === exportUrl);
      expect(req.request.method).toBe('GET');
      expect(req.request.responseType).toBe('blob');
      expect(req.request.headers.get('Accept')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      const blob = new Blob(['xlsx']);
      req.flush(blob);

      expect(createUrl).toHaveBeenCalledOnceWith(blob);
      expect(anchorClick).toHaveBeenCalledTimes(1);
      expect(downloadName).toMatch(/^users-\d{4}-\d{2}-\d{2}\.xlsx$/);
      expect(revokeUrl).toHaveBeenCalledOnceWith('blob:users');
    });

    it('reports a failed export and downloads nothing', () => {
      const anchorClick = spyOn(HTMLAnchorElement.prototype, 'click');
      init();

      click(exportButton());
      httpMock.expectOne(r => r.url === exportUrl)
        .error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });

      expect(anchorClick).not.toHaveBeenCalled();
      expect(logger.error).toHaveBeenCalled();
      expect(toastError).toHaveBeenCalledOnceWith('Failed to export the users');
    });

    it('is labelled "Export all" and sends neither the search nor the sort, which the export ignores', fakeAsync(() => {
      spyOn(HTMLAnchorElement.prototype, 'click');
      init();
      click(headerCell('Email'));
      listRequest().flush(collection([ada]));
      fixture.detectChanges();

      expect(exportButton().getAttribute('title')).toBe('Export all');
      expect(exportButton().getAttribute('aria-label')).toBe('Export all');

      click(exportButton());
      const req = httpMock.expectOne(r => r.url === exportUrl);

      expect(req.request.params.keys()).toEqual([]);
      req.flush(new Blob(['xlsx']));
    }));
  });
});
