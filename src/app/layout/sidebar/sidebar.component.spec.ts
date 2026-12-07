import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { User } from '@core/models';
import { SidebarService } from '@services/sidebar.service';
import {
  ADMIN_MENU,
  ADMIN_USER,
  AuthServiceStub,
  CLIENT_USER,
  LAYOUT_TEST_ROUTES,
  adminLandingPages,
  readMenu,
  resolveAdminPage
} from '../layout.testing';
import { SidebarComponent } from './sidebar.component';

describe('SidebarComponent', () => {
  let fixture: ComponentFixture<SidebarComponent>;
  let auth: AuthServiceStub;
  let router: Router;
  let sidebarService: SidebarService;

  function create(user: User | null = ADMIN_USER): void {
    auth = new AuthServiceStub(user);
    TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter(LAYOUT_TEST_ROUTES),
        provideNoopAnimations(),
        { provide: AuthService, useValue: auth }
      ]
    });
    router = TestBed.inject(Router);
    sidebarService = TestBed.inject(SidebarService);
    fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function menu() {
    return readMenu(el(), 'a.sidebar__link', '.sidebar__link-text');
  }

  function labels(): string[] {
    return menu().map(entry => entry.label);
  }

  function activeLabels(): string[] {
    return readMenu(el(), 'a.sidebar__link.sidebar__link--active', '.sidebar__link-text').map(entry => entry.label);
  }

  function sectionHeader(title: string): HTMLElement {
    return Array.from(el().querySelectorAll<HTMLElement>('.sidebar__section-header'))
      .find(header => header.querySelector('.sidebar__section-title')!.textContent!.trim() === title)!;
  }

  /** Lets leave animations and router link updates finish, then renders again. */
  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function goTo(url: string): Promise<void> {
    await router.navigateByUrl(url);
    await settle();
  }

  function text(selector: string): string {
    return el().querySelector(selector)!.textContent!.trim();
  }

  describe('menu for an admin', () => {
    beforeEach(() => create());

    it('lists every admin destination with its link', () => {
      expect(menu()).toEqual(ADMIN_MENU);
    });

    it('links only to pages that exist in the route table', () => {
      const dead = menu().filter(entry => resolveAdminPage(entry.href) === null);

      expect(dead).toEqual([]);
    });

    it('reaches the dashboard and every list page of the route table', () => {
      const reached = menu().map(entry => resolveAdminPage(entry.href));
      const unreachable = adminLandingPages().filter(page => !reached.includes(page));

      expect(unreachable).toEqual([]);
    });

    it('groups the entries into hubs', () => {
      const groups = Array.from(el().querySelectorAll<HTMLElement>('.sidebar__section')).map(section => ({
        title: section.querySelector('.sidebar__section-title')!.textContent!.trim(),
        entries: readMenu(section, 'a.sidebar__link', '.sidebar__link-text').map(entry => entry.label)
      }));

      expect(groups).toEqual([
        { title: 'Customer hub', entries: ['Customers', 'Agents'] },
        { title: 'Actions hub', entries: ['Shop orders'] },
        { title: 'Product hub', entries: ['Products', 'Product categories', 'Discounts'] },
        {
          title: 'Ecommerce hub',
          entries: [
            'Payment types',
            'Warehouse',
            'DHL shipments',
            'Delivery types',
            'Delivery prices',
            'Tax types',
            'Country',
            'Fuel surcharge',
            'Packaging price'
          ]
        },
        { title: 'User hub', entries: ['Users'] }
      ]);
    });

    it('hides the entries of a hub when its header is clicked and shows them again on the next click', async () => {
      sectionHeader('Product hub').click();
      await settle();

      expect(labels()).not.toContain('Products');
      expect(labels()).not.toContain('Discounts');
      expect(labels()).toContain('Customers');
      expect(labels()).toContain('Payment types');

      sectionHeader('Product hub').click();
      await settle();

      expect(menu()).toEqual(ADMIN_MENU);
    });
  });

  describe('menu for a user without the admin role', () => {
    it('hides the dashboard and every hub', () => {
      create(CLIENT_USER);

      const adminOnly = ADMIN_MENU.filter(entry => !['Support', 'Documentation'].includes(entry.label)).map(entry => entry.label);
      adminOnly.forEach(label => expect(labels()).withContext(label).not.toContain(label));
      expect(el().querySelector('.sidebar__section')).toBeNull();
      expect(el().querySelector('.sidebar__toggle')).toBeNull();
    });
  });

  describe('active entry', () => {
    beforeEach(() => create());

    it('marks nothing before a navigation', () => {
      expect(activeLabels()).toEqual([]);
    });

    ADMIN_MENU.forEach(entry => {
      it(`marks only "${entry.label}" on ${entry.href}`, async () => {
        await goTo(entry.href);

        expect(activeLabels()).toEqual([entry.label]);
      });
    });

    it('keeps the list entry marked on an edit page', async () => {
      await goTo('/admin/products/12/edit');
      expect(activeLabels()).toEqual(['Products']);

      await goTo('/admin/product-categories/new');
      expect(activeLabels()).toEqual(['Product categories']);

      await goTo('/admin/delivery-prices/3/edit');
      expect(activeLabels()).toEqual(['Delivery prices']);
    });

    it('keeps the entry marked when the URL carries query parameters', async () => {
      await goTo('/admin/shop-orders/list?page=2&status=paid');

      expect(activeLabels()).toEqual(['Shop orders']);
    });

    it('moves the mark on the next navigation', async () => {
      await goTo('/admin/users/list');
      await goTo('/admin/customers/list');

      expect(activeLabels()).toEqual(['Customers']);
    });
  });

  describe('collapse', () => {
    beforeEach(() => create());

    it('is expanded at first', () => {
      expect(sidebarService.isCollapsed()).toBeFalse();
      expect(el().querySelector('.sidebar')!.classList).not.toContain('sidebar--collapsed');
    });

    it('collapses and expands through SidebarService when the toggle is clicked', () => {
      const toggle = el().querySelector<HTMLButtonElement>('.sidebar__toggle')!;

      toggle.click();
      fixture.detectChanges();
      expect(sidebarService.isCollapsed()).toBeTrue();
      expect(el().querySelector('.sidebar')!.classList).toContain('sidebar--collapsed');
      expect(el().querySelector('.icon-collapse')!.classList).toContain('sidebar__icon--rotated');

      toggle.click();
      fixture.detectChanges();
      expect(sidebarService.isCollapsed()).toBeFalse();
      expect(el().querySelector('.sidebar')!.classList).not.toContain('sidebar--collapsed');
    });

    it('follows a change made elsewhere through SidebarService', () => {
      sidebarService.toggleSidebar();
      fixture.detectChanges();

      expect(el().querySelector('.sidebar')!.classList).toContain('sidebar--collapsed');
    });

    it('keeps every entry reachable while collapsed, even in a hub that was closed', async () => {
      sectionHeader('Ecommerce hub').click();
      await settle();
      expect(labels()).not.toContain('Tax types');

      sidebarService.toggleSidebar();
      await settle();

      expect(menu()).toEqual(ADMIN_MENU);
    });
  });

  describe('signed-in user', () => {
    it('shows the full name and the role', () => {
      create();

      expect(text('.sidebar__user-name')).toBe('Ada Admin');
      expect(text('.sidebar__user-role')).toBe('Admin');
    });

    it('falls back to the first name when the last name is missing', () => {
      create({ ...ADMIN_USER, lastName: '' });

      expect(text('.sidebar__user-name')).toBe('Ada');
    });

    it('falls back to the email address when the name is missing', () => {
      create({ ...ADMIN_USER, firstName: '', lastName: '' });

      expect(text('.sidebar__user-name')).toBe('admin@starlinger.com');
    });

    it('renders for a user record without name, email and roles', () => {
      create({ id: 9 } as User);

      expect(text('.sidebar__user-name')).toBe('');
      expect(text('.sidebar__user-role')).toBe('User');
    });

    it('follows a change of the current user', () => {
      create();

      auth.setUser({ ...ADMIN_USER, firstName: 'Grace', lastName: 'Hopper' });
      fixture.detectChanges();

      expect(text('.sidebar__user-name')).toBe('Grace Hopper');
    });

    it('hides the user block when nobody is signed in', () => {
      create(null);

      expect(el().querySelector('.sidebar__user')).toBeNull();
    });
  });

  describe('user dropdown and logout', () => {
    beforeEach(() => create());

    async function toggleDropdown(): Promise<void> {
      el().querySelector<HTMLElement>('.sidebar__user-row')!.click();
      await settle();
    }

    it('is closed at first and opens on a click on the user row', async () => {
      expect(el().querySelector('.sidebar__user-dropdown')).toBeNull();

      await toggleDropdown();

      expect(text('.sidebar__user-logout')).toBe('Logout');
    });

    it('closes on a second click on the user row', async () => {
      await toggleDropdown();
      await toggleDropdown();

      expect(el().querySelector('.sidebar__user-dropdown')).toBeNull();
    });

    it('closes on a click outside the user block', async () => {
      await toggleDropdown();

      document.body.click();
      await settle();

      expect(el().querySelector('.sidebar__user-dropdown')).toBeNull();
    });

    it('logs out through AuthService and goes to the login page', async () => {
      const navigate = spyOn(router, 'navigate').and.resolveTo(true);
      await toggleDropdown();

      el().querySelector<HTMLElement>('.sidebar__user-logout')!.click();
      await settle();

      expect(auth.logout).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledOnceWith(['/login']);
      expect(el().querySelector('.sidebar__user')).toBeNull();
    });

    it('does not log out when the dropdown is only opened', async () => {
      await toggleDropdown();

      expect(auth.logout).not.toHaveBeenCalled();
    });
  });
});
