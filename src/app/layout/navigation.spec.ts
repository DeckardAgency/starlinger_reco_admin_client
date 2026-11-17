import { routes } from '../app.routes';
import { NAV_DASHBOARD, NAV_SECTIONS, NAV_SUPPORT, NavItem, isNavItemActive } from './navigation';

describe('admin navigation', () => {
  const items: NavItem[] = [NAV_DASHBOARD, ...NAV_SECTIONS.flatMap(section => section.items), ...NAV_SUPPORT];
  const adminPaths = (routes.find(route => route.path === 'admin')?.children ?? []).map(route => route.path);

  it('lists every destination once', () => {
    expect(new Set(items.map(item => item.route)).size).toBe(items.length);
    expect(new Set(items.map(item => item.label)).size).toBe(items.length);
  });

  it('links only to paths of the route table and derives the segment from the link', () => {
    items.forEach(item => {
      expect(adminPaths).withContext(item.label).toContain(item.route.replace('/admin/', ''));
      expect(item.route.split('/')[2]).withContext(item.label).toBe(item.segment);
      expect(item.iconPaths.length).withContext(item.label).toBeGreaterThan(0);
    });
  });

  describe('isNavItemActive', () => {
    const products = items.find(item => item.label === 'Products')!;

    it('is active on every page of the feature', () => {
      expect(isNavItemActive('/admin/products/list', products)).toBeTrue();
      expect(isNavItemActive('/admin/products/12/edit?tab=gallery', products)).toBeTrue();
      expect(isNavItemActive('/admin/products', products)).toBeTrue();
    });

    it('is not active on a feature whose path only starts the same way', () => {
      expect(isNavItemActive('/admin/product-categories/list', products)).toBeFalse();
    });

    it('is not active when the segment appears elsewhere in the URL', () => {
      expect(isNavItemActive('/admin/users/new?returnTo=/admin/products/list', products)).toBeFalse();
      expect(isNavItemActive('/login', NAV_DASHBOARD)).toBeFalse();
    });

    it('marks the dashboard on its own URL', () => {
      expect(isNavItemActive('/admin/dashboard', NAV_DASHBOARD)).toBeTrue();
    });
  });
});
