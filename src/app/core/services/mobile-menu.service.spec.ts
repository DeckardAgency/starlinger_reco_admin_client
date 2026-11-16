import { TestBed } from '@angular/core/testing';
import { MobileMenuService } from './mobile-menu.service';

describe('MobileMenuService', () => {
  let service: MobileMenuService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MobileMenuService);
  });

  it('starts closed', () => {
    expect(service.isOpen()).toBeFalse();
  });

  it('opens and closes on toggle', () => {
    service.toggle();
    expect(service.isOpen()).toBeTrue();

    service.toggle();
    expect(service.isOpen()).toBeFalse();
  });

  it('closes an open menu', () => {
    service.toggle();

    service.close();

    expect(service.isOpen()).toBeFalse();
  });

  it('stays closed when close is called on a closed menu', () => {
    service.close();

    expect(service.isOpen()).toBeFalse();
  });
});
