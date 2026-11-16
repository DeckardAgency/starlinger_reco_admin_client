import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { User } from '@core/models';
import { MobileMenuService } from '@services/mobile-menu.service';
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
import { MobileMenuComponent } from './mobile-menu.component';

describe('MobileMenuComponent', () => {
  let fixture: ComponentFixture<MobileMenuComponent>;
  let auth: AuthServiceStub;
  let router: Router;
  let menuService: MobileMenuService;
  let hamburger: HTMLButtonElement;

  function create(user: User | null = ADMIN_USER): void {
    auth = new AuthServiceStub(user);
    TestBed.configureTestingModule({
      imports: [MobileMenuComponent],
      providers: [
        provideRouter(LAYOUT_TEST_ROUTES),
        provideNoopAnimations(),
        { provide: AuthService, useValue: auth }
      ]
    });
    router = TestBed.inject(Router);
    menuService = TestBed.inject(MobileMenuService);
    fixture = TestBed.createComponent(MobileMenuComponent);
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function panel(): HTMLElement | null {
    return el().querySelector('.mobile-menu');
  }

  /** Lets leave animations and router link updates finish, then renders again. */
  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function openMenu(): Promise<void> {
    menuService.toggle();
    await settle();
  }

  function menu() {
    return readMenu(el(), 'a.mobile-menu__link', '.mobile-menu__link-text');
  }

  function link(label: string): HTMLAnchorElement {
    return Array.from(el().querySelectorAll<HTMLAnchorElement>('a.mobile-menu__link'))
      .find(candidate => candidate.querySelector('.mobile-menu__link-text')!.textContent!.trim() === label)!;
  }

  function activeLabels(): string[] {
    return readMenu(el(), 'a.mobile-menu__link.mobile-menu__link--active', '.mobile-menu__link-text').map(entry => entry.label);
  }

  async function goTo(url: string): Promise<void> {
    await router.navigateByUrl(url);
    await settle();
  }

  beforeEach(() => {
    // The component looks up the top bar button to tell a toggle click from an outside click.
    hamburger = document.createElement('button');
    hamburger.className = 'top-bar__hamburger';
    document.body.appendChild(hamburger);
  });

  afterEach(() => hamburger.remove());

  describe('open and close', () => {
    beforeEach(() => create());

    it('renders nothing while closed', () => {
      expect(panel()).toBeNull();
      expect(el().querySelector('.mobile-menu__overlay')).toBeNull();
    });

    it('opens when MobileMenuService is toggled', async () => {
      await openMenu();

      expect(panel()).not.toBeNull();
      expect(el().querySelector('.mobile-menu__overlay')).not.toBeNull();
    });

    it('closes when MobileMenuService is toggled again', async () => {
      await openMenu();

      menuService.toggle();
      await settle();

      expect(panel()).toBeNull();
    });

    it('closes through the service on the close button', async () => {
      await openMenu();

      el().querySelector<HTMLButtonElement>('.mobile-menu__close')!.click();
      await settle();

      expect(menuService.isOpen()).toBeFalse();
      expect(panel()).toBeNull();
    });

    it('closes on a click on the overlay', async () => {
      await openMenu();

      el().querySelector<HTMLElement>('.mobile-menu__overlay')!.click();
      fixture.detectChanges();

      expect(menuService.isOpen()).toBeFalse();
    });

    it('closes on a click elsewhere on the page', async () => {
      await openMenu();
      const outside = document.createElement('div');
      document.body.appendChild(outside);

      outside.click();
      fixture.detectChanges();
      outside.remove();

      expect(menuService.isOpen()).toBeFalse();
    });

    it('stays open on a click inside the panel', async () => {
      await openMenu();

      el().querySelector<HTMLElement>('.mobile-menu__section-title')!.click();
      fixture.detectChanges();

      expect(menuService.isOpen()).toBeTrue();
    });

    it('leaves a click on the top bar button to the top bar', async () => {
      await openMenu();

      hamburger.click();
      fixture.detectChanges();

      expect(menuService.isOpen()).toBeTrue();
    });

    it('closes when a menu entry is clicked', async () => {
      await openMenu();

      link('Customers').click();
      await settle();

      expect(menuService.isOpen()).toBeFalse();
      expect(router.url).toBe('/admin/customers/list');
    });

    it('closes after a navigation that was started elsewhere', async () => {
      await openMenu();

      await goTo('/admin/users/list');

      expect(menuService.isOpen()).toBeFalse();
      expect(panel()).toBeNull();
    });
  });

  describe('menu for an admin', () => {
    beforeEach(async () => {
      create();
      await openMenu();
    });

    it('links only to pages that exist in the route table', () => {
      const dead = menu().filter(entry => resolveAdminPage(entry.href) === null);

      expect(menu().length).toBeGreaterThan(0);
      expect(dead).toEqual([]);
    });

    it('starts with the dashboard, customers and agents', () => {
      expect(menu().slice(0, 3).map(entry => [entry.label, resolveAdminPage(entry.href)])).toEqual([
        ['Dashboard', 'dashboard'],
        ['Customers', 'customers/list'],
        ['Agents', 'agents/list']
      ]);
    });

    it('offers every destination the sidebar offers', () => {
      pending('Product categories, Delivery prices, Tax types, Fuel surcharge, Packaging price, Support and Documentation are missing from the mobile menu');

      const reached = menu().map(entry => ({ label: entry.label, page: resolveAdminPage(entry.href) }));
      const expected = ADMIN_MENU.map(entry => ({ label: entry.label, page: resolveAdminPage(entry.href) }));
      expect(reached).toEqual(expected);
    });

    it('reaches the dashboard and every list page of the route table', () => {
      pending('Seven list pages of the route table cannot be reached from the mobile menu');

      const reached = menu().map(entry => resolveAdminPage(entry.href));
      expect(adminLandingPages().filter(page => !reached.includes(page))).toEqual([]);
    });

    it('groups the entries into hubs', () => {
      expect(Array.from(el().querySelectorAll('.mobile-menu__section-title')).map(title => title.textContent!.trim()))
        .toEqual(['Customer hub', 'Actions hub', 'Product hub', 'Ecommerce hub', 'User hub']);
    });
  });

  describe('menu for a user without the admin role', () => {
    it('shows no admin destination', async () => {
      create(CLIENT_USER);
      await openMenu();

      expect(menu()).toEqual([]);
      expect(el().querySelector('.mobile-menu__section')).toBeNull();
    });
  });

  describe('active entry', () => {
    beforeEach(() => create());

    async function activeOn(url: string): Promise<string[]> {
      await goTo(url);
      // Navigation closes the menu, so open it again to read the state.
      await openMenu();
      return activeLabels();
    }

    const cases: Array<[string, string]> = [
      ['/admin/dashboard', 'Dashboard'],
      ['/admin/customers/list', 'Customers'],
      ['/admin/agents/list', 'Agents'],
      ['/admin/shop-orders/list', 'Shop orders'],
      ['/admin/products/list', 'Products'],
      ['/admin/discounts/list', 'Discounts'],
      ['/admin/payment-types/list', 'Payment types'],
      ['/admin/warehouses/list', 'Warehouse'],
      ['/admin/delivery-types/list', 'Delivery types'],
      ['/admin/countries/list', 'Country'],
      ['/admin/users/list', 'Users']
    ];

    cases.forEach(([url, label]) => {
      it(`marks only "${label}" on ${url}`, async () => {
        expect(await activeOn(url)).toEqual([label]);
      });
    });

    it('keeps the list entry marked on an edit page', async () => {
      expect(await activeOn('/admin/products/12/edit')).toEqual(['Products']);
      expect(await activeOn('/admin/warehouses/4/edit')).toEqual(['Warehouse']);
    });

    it('does not mark Products on a product category page', async () => {
      expect(await activeOn('/admin/product-categories/list')).not.toContain('Products');
    });
  });

  describe('signed-in user', () => {
    it('shows the full name and the role', async () => {
      create();
      await openMenu();

      expect(el().querySelector('.mobile-menu__user-name')!.textContent!.trim()).toBe('Ada Admin');
      expect(el().querySelector('.mobile-menu__user-role')!.textContent!.trim()).toBe('Admin');
    });

    it('falls back to the first name when the last name is missing', async () => {
      create({ ...ADMIN_USER, lastName: '' });
      await openMenu();

      expect(el().querySelector('.mobile-menu__user-name')!.textContent!.trim()).toBe('Ada');
    });

    it('falls back to the email address when the name is missing', async () => {
      create({ ...ADMIN_USER, firstName: '', lastName: '' });
      await openMenu();

      expect(el().querySelector('.mobile-menu__user-name')!.textContent!.trim()).toBe('admin@starlinger.com');
    });

    it('follows a change of the current user', async () => {
      create();
      await openMenu();

      auth.setUser({ ...ADMIN_USER, firstName: 'Grace', lastName: 'Hopper' });
      fixture.detectChanges();

      expect(el().querySelector('.mobile-menu__user-name')!.textContent!.trim()).toBe('Grace Hopper');
    });

    it('hides the user block when nobody is signed in', async () => {
      create(null);
      await openMenu();

      expect(el().querySelector('.mobile-menu__user')).toBeNull();
    });
  });

  describe('logout', () => {
    beforeEach(async () => {
      create();
      await openMenu();
    });

    async function toggleDropdown(): Promise<void> {
      el().querySelector<HTMLElement>('.mobile-menu__user-row')!.click();
      await settle();
    }

    it('shows Logout after a click on the user row and hides it on the next click', async () => {
      expect(el().querySelector('.mobile-menu__user-dropdown')).toBeNull();

      await toggleDropdown();
      expect(el().querySelector('.mobile-menu__user-logout')!.textContent!.trim()).toBe('Logout');
      expect(menuService.isOpen()).toBeTrue();

      await toggleDropdown();
      expect(el().querySelector('.mobile-menu__user-dropdown')).toBeNull();
    });

    it('logs out through AuthService, goes to the login page and closes the menu', async () => {
      const navigate = spyOn(router, 'navigate').and.resolveTo(true);
      await toggleDropdown();

      el().querySelector<HTMLElement>('.mobile-menu__user-logout')!.click();
      fixture.detectChanges();

      expect(auth.logout).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledOnceWith(['/login']);
      expect(menuService.isOpen()).toBeFalse();
    });
  });
});
