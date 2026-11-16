import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MobileMenuService } from '@services/mobile-menu.service';
import { TopBarComponent } from './top-bar.component';

describe('TopBarComponent', () => {
  let fixture: ComponentFixture<TopBarComponent>;
  let menuService: MobileMenuService;

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function click(selector: string): void {
    el().querySelector<HTMLElement>(selector)!.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TopBarComponent] });
    menuService = TestBed.inject(MobileMenuService);
    fixture = TestBed.createComponent(TopBarComponent);
    fixture.detectChanges();
  });

  it('shows the logo as a link to the admin area', () => {
    const logo = el().querySelector<HTMLAnchorElement>('a.top-bar__logo')!;

    expect(logo.getAttribute('href')).toBe('/admin');
    expect(logo.querySelector('img')!.getAttribute('alt')).toBe('Starlinger Admin');
  });

  describe('mobile menu button', () => {
    it('opens the mobile menu through MobileMenuService', () => {
      expect(menuService.isOpen()).toBeFalse();

      click('.top-bar__hamburger');

      expect(menuService.isOpen()).toBeTrue();
    });

    it('closes the mobile menu on the next click', () => {
      click('.top-bar__hamburger');
      click('.top-bar__hamburger');

      expect(menuService.isOpen()).toBeFalse();
    });

    it('closes a menu that was opened elsewhere', () => {
      menuService.toggle();

      click('.top-bar__hamburger');

      expect(menuService.isOpen()).toBeFalse();
    });
  });

  describe('mobile search', () => {
    it('is hidden at first', () => {
      expect(el().querySelector('.top-bar__mobile-search')).toBeNull();
      expect(el().querySelector('.top-bar')!.classList).not.toContain('top-bar--search-open');
      expect(el().querySelectorAll('ui-search').length).toBe(1);
    });

    it('opens a second search field below the bar and closes it again', () => {
      click('.top-bar__action-btn--mobile-search');

      expect(el().querySelector('.top-bar__mobile-search ui-search')).not.toBeNull();
      expect(el().querySelector('.top-bar')!.classList).toContain('top-bar--search-open');

      click('.top-bar__action-btn--mobile-search');

      expect(el().querySelector('.top-bar__mobile-search')).toBeNull();
      expect(el().querySelector('.top-bar')!.classList).not.toContain('top-bar--search-open');
    });

    it('does not touch the mobile menu', () => {
      click('.top-bar__action-btn--mobile-search');

      expect(menuService.isOpen()).toBeFalse();
    });
  });
});
