import { Component } from '@angular/core';
import { Route, Routes } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { routes } from '../app.routes';
import { User } from '@core/models';

export interface MenuEntry {
  label: string;
  href: string;
}

/** Every destination the admin navigation is expected to offer, in display order. */
export const ADMIN_MENU: MenuEntry[] = [
  { label: 'Dashboard', href: '/admin/dashboard' },
  { label: 'Customers', href: '/admin/customers/list' },
  { label: 'Agents', href: '/admin/agents/list' },
  { label: 'Shop orders', href: '/admin/shop-orders/list' },
  { label: 'Products', href: '/admin/products/list' },
  { label: 'Product categories', href: '/admin/product-categories/list' },
  { label: 'Discounts', href: '/admin/discounts/list' },
  { label: 'Payment types', href: '/admin/payment-types/list' },
  { label: 'Warehouse', href: '/admin/warehouses/list' },
  { label: 'DHL shipments', href: '/admin/dhl-shipments/list' },
  { label: 'Delivery types', href: '/admin/delivery-types/list' },
  { label: 'Delivery prices', href: '/admin/delivery-prices/list' },
  { label: 'Tax types', href: '/admin/tax-types/list' },
  { label: 'Country', href: '/admin/countries/list' },
  { label: 'Fuel surcharge', href: '/admin/fuel-surcharges/list' },
  { label: 'Packaging price', href: '/admin/packaging-prices/list' },
  { label: 'Users', href: '/admin/users/list' },
  { label: 'Support', href: '/admin/support-tickets/list' },
  { label: 'Documentation', href: '/admin/documentation/list' }
];

export const ADMIN_USER: User = {
  id: 1,
  email: 'admin@starlinger.com',
  roles: ['ROLE_ADMIN'],
  firstName: 'Ada',
  lastName: 'Admin'
};

export const CLIENT_USER: User = {
  id: 2,
  email: 'client@starlinger.com',
  roles: ['ROLE_CLIENT'],
  firstName: 'Carl',
  lastName: 'Client'
};

/** Stand-in for AuthService: same read API, no HTTP. */
export class AuthServiceStub {
  private readonly user$ = new BehaviorSubject<User | null>(null);
  readonly currentUser$ = this.user$.asObservable();
  readonly logout = jasmine.createSpy('logout').and.callFake(() => this.user$.next(null));

  constructor(user: User | null) {
    this.user$.next(user);
  }

  setUser(user: User | null): void {
    this.user$.next(user);
  }

  getCurrentUser(): User | null {
    return this.user$.value;
  }

  isAuthenticated(): boolean {
    return this.user$.value !== null;
  }

  hasRole(role: string): boolean {
    return !!this.user$.value?.roles?.includes(role);
  }
}

@Component({ template: '' })
export class BlankPageComponent {}

/** Routes that accept any admin URL, so navigation can be driven without loading feature pages. */
export const LAYOUT_TEST_ROUTES: Routes = [
  { path: 'login', component: BlankPageComponent },
  { path: 'admin', children: [{ path: '**', component: BlankPageComponent }] }
];

function adminChildren(): Route[] {
  return routes.find(route => route.path === 'admin')?.children ?? [];
}

/**
 * Resolves a static admin URL against the real route table, following redirects.
 * Returns the path of the page route that renders it, or null for a dead link.
 */
export function resolveAdminPage(url: string): string | null {
  const match = /^\/admin(?:\/(.*))?$/.exec(url);
  if (!match) {
    return null;
  }
  let path = match[1] ?? '';
  for (let hops = 0; hops < 5; hops++) {
    const route = adminChildren().find(candidate => candidate.path === path);
    if (!route) {
      return null;
    }
    if (typeof route.redirectTo === 'string') {
      path = route.redirectTo;
      continue;
    }
    return route.loadComponent || route.component ? path : null;
  }
  return null;
}

/** The pages of the real route table that a menu has to reach: the dashboard and every list page. */
export function adminLandingPages(): string[] {
  return adminChildren()
    .filter(route => !!route.loadComponent && (route.path === 'dashboard' || route.path!.endsWith('/list')))
    .map(route => route.path!);
}

/** Reads the links of a rendered menu as label and href pairs, in DOM order. */
export function readMenu(root: HTMLElement, linkSelector: string, textSelector: string): MenuEntry[] {
  return Array.from(root.querySelectorAll<HTMLAnchorElement>(linkSelector)).map(link => ({
    label: link.querySelector(textSelector)!.textContent!.trim(),
    href: link.getAttribute('href')!
  }));
}
