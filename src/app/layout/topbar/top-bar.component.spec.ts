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

  it('offers no search field and no button without a function', () => {
    expect(el().querySelector('ui-search')).toBeNull();
    expect(Array.from(el().querySelectorAll('button')).map(button => button.className)).toEqual(['top-bar__hamburger']);
  });
});
