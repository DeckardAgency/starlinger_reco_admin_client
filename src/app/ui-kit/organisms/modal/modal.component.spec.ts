import { Component } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ModalComponent } from './modal.component';

@Component({
  standalone: true,
  imports: [ModalComponent],
  template: `
    @if (rendered) {
      <ui-modal
        [isOpen]="open"
        (isOpenChange)="open = $event; changes.push($event)"
        (closed)="closedCount = closedCount + 1"
        [title]="title"
        [showClose]="showClose"
        [closeOnBackdrop]="closeOnBackdrop"
        [closeOnEscape]="closeOnEscape"
        [preventBodyScroll]="preventBodyScroll"
        [size]="size"
      >
        <p class="body-content">Body text</p>
        <button modalFooter type="button" class="footer-action">Save</button>
      </ui-modal>
    }
  `
})
class HostComponent {
  rendered = true;
  open = false;
  title = 'Rename product';
  showClose = true;
  closeOnBackdrop = true;
  closeOnEscape = true;
  preventBodyScroll = true;
  size: 'sm' | 'md' | 'lg' | 'xl' | 'full' = 'md';
  changes: boolean[] = [];
  closedCount = 0;
}

describe('ModalComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let hostComponent: HostComponent;
  let host: HTMLElement;

  // Also lets the leave animation finish, so a closed modal is gone from the DOM.
  function render(): void {
    fixture.detectChanges();
    flush();
    fixture.detectChanges();
  }

  function overlay(): HTMLElement | null {
    return host.querySelector<HTMLElement>('.ui-modal__overlay');
  }

  function pressEscape(): void {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    render();
  }

  beforeEach(() => {
    document.body.style.overflow = '';
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideNoopAnimations()]
    });
    fixture = TestBed.createComponent(HostComponent);
    hostComponent = fixture.componentInstance;
    host = fixture.nativeElement;
  });

  afterEach(() => {
    document.body.style.overflow = '';
  });

  describe('rendering', () => {
    it('renders nothing while closed', fakeAsync(() => {
      render();

      expect(overlay()).toBeNull();
      expect(host.querySelector('.body-content')).toBeNull();
    }));

    it('renders title, projected body and footer while open', fakeAsync(() => {
      hostComponent.open = true;
      render();

      expect(overlay()!.getAttribute('role')).toBe('dialog');
      expect(host.querySelector('.ui-modal__title')!.textContent!.trim()).toBe('Rename product');
      expect(host.querySelector('.ui-modal__body .body-content')!.textContent!.trim()).toBe('Body text');
      expect(host.querySelector('.ui-modal__footer .footer-action')).not.toBeNull();
    }));

    it('applies the size', fakeAsync(() => {
      hostComponent.open = true;
      hostComponent.size = 'lg';
      render();

      expect(host.querySelector('.ui-modal__container')!.classList).toContain('ui-modal__container--lg');
    }));

    it('hides the close button when configured', fakeAsync(() => {
      hostComponent.open = true;
      hostComponent.showClose = false;
      render();

      expect(host.querySelector('.ui-modal__close')).toBeNull();
      expect(host.querySelector('.ui-modal__title')).not.toBeNull();
    }));

    it('renders no header without a title and a close button', fakeAsync(() => {
      hostComponent.open = true;
      hostComponent.showClose = false;
      hostComponent.title = '';
      render();

      expect(host.querySelector('.ui-modal__header')).toBeNull();
    }));

    it('opens and closes with the bound state', fakeAsync(() => {
      render();

      hostComponent.open = true;
      render();
      expect(overlay()).not.toBeNull();

      hostComponent.open = false;
      render();
      expect(overlay()).toBeNull();
      expect(hostComponent.changes).toEqual([]);
      expect(hostComponent.closedCount).toBe(0);
    }));
  });

  describe('closing', () => {
    beforeEach(() => {
      hostComponent.open = true;
    });

    it('closes through the close button and tells the parent', fakeAsync(() => {
      render();

      host.querySelector<HTMLButtonElement>('.ui-modal__close')!.click();
      render();

      expect(hostComponent.changes).toEqual([false]);
      expect(hostComponent.closedCount).toBe(1);
      expect(overlay()).toBeNull();
    }));

    it('closes on Escape', fakeAsync(() => {
      render();

      pressEscape();

      expect(hostComponent.changes).toEqual([false]);
      expect(hostComponent.closedCount).toBe(1);
      expect(overlay()).toBeNull();
    }));

    it('stays open on Escape when configured not to close', fakeAsync(() => {
      hostComponent.closeOnEscape = false;
      render();

      pressEscape();

      expect(hostComponent.changes).toEqual([]);
      expect(hostComponent.closedCount).toBe(0);
      expect(overlay()).not.toBeNull();
    }));

    it('ignores other keys', fakeAsync(() => {
      render();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      render();

      expect(overlay()).not.toBeNull();
      expect(hostComponent.closedCount).toBe(0);
    }));

    it('closes on a backdrop click', fakeAsync(() => {
      render();

      overlay()!.click();
      render();

      expect(hostComponent.changes).toEqual([false]);
      expect(hostComponent.closedCount).toBe(1);
      expect(overlay()).toBeNull();
    }));

    it('stays open on a backdrop click when configured not to close', fakeAsync(() => {
      hostComponent.closeOnBackdrop = false;
      render();

      overlay()!.click();
      render();

      expect(hostComponent.changes).toEqual([]);
      expect(hostComponent.closedCount).toBe(0);
      expect(overlay()).not.toBeNull();
    }));

    it('stays open when the click lands inside the dialog', fakeAsync(() => {
      render();

      host.querySelector<HTMLElement>('.body-content')!.click();
      host.querySelector<HTMLElement>('.ui-modal__container')!.click();
      render();

      expect(hostComponent.closedCount).toBe(0);
      expect(overlay()).not.toBeNull();
    }));

    it('can still be closed with the button when backdrop and Escape are switched off', fakeAsync(() => {
      hostComponent.closeOnBackdrop = false;
      hostComponent.closeOnEscape = false;
      render();

      host.querySelector<HTMLButtonElement>('.ui-modal__close')!.click();
      render();

      expect(hostComponent.changes).toEqual([false]);
      expect(overlay()).toBeNull();
    }));
  });

  it('does not emit on Escape while closed', fakeAsync(() => {
    render();

    pressEscape();

    expect(hostComponent.changes).toEqual([]);
    expect(hostComponent.closedCount).toBe(0);
  }));

  describe('page scroll lock', () => {
    it('locks page scrolling while open and releases it on close', fakeAsync(() => {
      hostComponent.open = true;
      render();
      expect(document.body.style.overflow).toBe('hidden');

      pressEscape();
      expect(document.body.style.overflow).toBe('');
    }));

    it('releases the lock when the parent closes the modal', fakeAsync(() => {
      hostComponent.open = true;
      render();

      hostComponent.open = false;
      render();

      expect(document.body.style.overflow).toBe('');
    }));

    it('leaves page scrolling alone when the lock is switched off', fakeAsync(() => {
      hostComponent.preventBodyScroll = false;
      hostComponent.open = true;
      render();

      expect(document.body.style.overflow).toBe('');
    }));

    it('releases the lock when the modal is removed while open', fakeAsync(() => {
      hostComponent.open = true;
      render();

      hostComponent.rendered = false;
      render();

      expect(document.body.style.overflow).toBe('');
    }));
  });
});
