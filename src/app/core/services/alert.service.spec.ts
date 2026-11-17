import { ComponentFixture, TestBed, fakeAsync, flush, flushMicrotasks } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { AlertService } from './alert.service';

// The service only publishes dialog requests; the dialog component resolves them.
// Both are exercised together so the promise contract is checked end to end.
describe('AlertService', () => {
  let service: AlertService;
  let fixture: ComponentFixture<AlertComponent>;
  let host: HTMLElement;

  interface Outcome<T> {
    settled: boolean;
    value?: T;
  }

  // Tracks a dialog promise without awaiting it, so a test can assert it is still open.
  function track<T>(promise: Promise<T>): Outcome<T> {
    const outcome: Outcome<T> = { settled: false };
    promise.then(value => {
      outcome.settled = true;
      outcome.value = value;
    });
    fixture.detectChanges();
    return outcome;
  }

  // Also lets the leave animation finish, so a closed dialog is gone from the DOM.
  function settle(): void {
    flushMicrotasks();
    fixture.detectChanges();
    flush();
  }

  function dialog(): HTMLElement | null {
    return host.querySelector('.alert');
  }

  function buttonTexts(): string[] {
    return Array.from(host.querySelectorAll<HTMLButtonElement>('.alert__button')).map(b => b.textContent!.trim());
  }

  function clickButton(text: string): void {
    const button = Array.from(host.querySelectorAll<HTMLButtonElement>('.alert__button'))
      .find(b => b.textContent!.trim() === text);
    if (!button) {
      throw new Error(`No dialog button "${text}"`);
    }
    button.click();
    settle();
  }

  function type(text: string): void {
    const textarea = host.querySelector<HTMLTextAreaElement>('.alert__input')!;
    textarea.value = text;
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function pressEscape(): void {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    settle();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AlertComponent],
      providers: [provideNoopAnimations()]
    });
    service = TestBed.inject(AlertService);
    fixture = TestBed.createComponent(AlertComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('shows no dialog until one is requested', () => {
    expect(dialog()).toBeNull();
  });

  describe('confirm', () => {
    it('shows the message, the default title and both buttons', fakeAsync(() => {
      track(service.confirm('Delete this product?'));

      expect(host.querySelector('.alert__title')!.textContent!.trim()).toBe('Confirm');
      expect(host.querySelector('.alert__message')!.textContent!.trim()).toBe('Delete this product?');
      expect(buttonTexts()).toEqual(['Cancel', 'Confirm']);
      expect(host.querySelector('.alert__input')).toBeNull();
    }));

    it('uses a custom title', fakeAsync(() => {
      track(service.confirm('Delete this product?', 'Delete product'));

      expect(host.querySelector('.alert__title')!.textContent!.trim()).toBe('Delete product');
    }));

    it('resolves true and closes when confirmed', fakeAsync(() => {
      const outcome = track(service.confirm('Delete this product?'));

      clickButton('Confirm');

      expect(outcome).toEqual({ settled: true, value: true });
      expect(dialog()).toBeNull();
    }));

    it('resolves false and closes when cancelled', fakeAsync(() => {
      const outcome = track(service.confirm('Delete this product?'));

      clickButton('Cancel');

      expect(outcome).toEqual({ settled: true, value: false });
      expect(dialog()).toBeNull();
    }));

    it('stays pending until the user answers', fakeAsync(() => {
      const outcome = track(service.confirm('Delete this product?'));

      settle();

      expect(outcome.settled).toBeFalse();
      expect(dialog()).not.toBeNull();
    }));

    it('settles a dialog that a second dialog replaces as not confirmed', fakeAsync(() => {
      const first = track(service.confirm('Delete this product?'));
      const second = track(service.confirm('Delete this category?'));
      settle();

      expect(first).toEqual({ settled: true, value: false });
      expect(second.settled).toBeFalse();
      expect(dialog()!.textContent).toContain('Delete this category?');

      clickButton('Confirm');

      expect(second).toEqual({ settled: true, value: true });
      expect(dialog()).toBeNull();
    }));

    it('settles a replaced message dialog as dismissed', fakeAsync(() => {
      const first = track(service.info('Saved'));
      const second = track(service.error('Failed'));
      settle();

      expect(first).toEqual({ settled: true, value: null });
      expect(second.settled).toBeFalse();
      clickButton('OK');
      expect(second).toEqual({ settled: true, value: true });
    }));

    it('resolves as not confirmed when dismissed with the close button', fakeAsync(() => {
      const outcome = track(service.confirm('Delete this product?'));

      host.querySelector<HTMLButtonElement>('.alert__close')!.click();
      settle();

      expect(outcome.settled).toBeTrue();
      expect(outcome.value).toBeFalse();
      expect(dialog()).toBeNull();
    }));

    it('resolves as not confirmed when dismissed with Escape', fakeAsync(() => {
      const outcome = track(service.confirm('Delete this product?'));

      pressEscape();

      expect(outcome.settled).toBeTrue();
      expect(outcome.value).toBeFalse();
      expect(dialog()).toBeNull();
    }));

    it('resolves as not confirmed when the overlay is clicked', fakeAsync(() => {
      const outcome = track(service.confirm('Delete this product?'));

      host.querySelector<HTMLElement>('.alert-overlay')!.click();
      settle();

      expect(outcome.settled).toBeTrue();
      expect(outcome.value).toBeFalse();
      expect(dialog()).toBeNull();
    }));

    it('ignores clicks inside the dialog body', fakeAsync(() => {
      const outcome = track(service.confirm('Delete this product?'));

      host.querySelector<HTMLElement>('.alert__message')!.click();
      settle();

      expect(outcome.settled).toBeFalse();
      expect(dialog()).not.toBeNull();
    }));
  });

  describe('prompt', () => {
    it('renders a text input with the placeholder and the custom confirm label', fakeAsync(() => {
      track(service.prompt('Why is the order cancelled?', 'Cancel order', {
        placeholder: 'Reason',
        confirmText: 'Cancel order'
      }));

      const textarea = host.querySelector<HTMLTextAreaElement>('.alert__input')!;
      expect(textarea.placeholder).toBe('Reason');
      expect(host.querySelector('.alert__title')!.textContent!.trim()).toBe('Cancel order');
      expect(buttonTexts()).toEqual(['Cancel', 'Cancel order']);
    }));

    it('uses default title and confirm label', fakeAsync(() => {
      track(service.prompt('Why is the order cancelled?'));

      expect(host.querySelector('.alert__title')!.textContent!.trim()).toBe('Input required');
      expect(buttonTexts()).toEqual(['Cancel', 'Confirm']);
    }));

    it('resolves with the trimmed text', fakeAsync(() => {
      const outcome = track(service.prompt('Why is the order cancelled?'));

      type('  Out of stock  ');
      clickButton('Confirm');

      expect(outcome).toEqual({ settled: true, value: 'Out of stock' });
      expect(dialog()).toBeNull();
    }));

    it('resolves null when cancelled, even with text entered', fakeAsync(() => {
      const outcome = track(service.prompt('Why is the order cancelled?'));

      type('Out of stock');
      clickButton('Cancel');

      expect(outcome).toEqual({ settled: true, value: null });
    }));

    it('resolves null when dismissed with Escape', fakeAsync(() => {
      const outcome = track(service.prompt('Why is the order cancelled?'));

      type('Out of stock');
      pressEscape();

      expect(outcome).toEqual({ settled: true, value: null });
    }));

    it('is required by default and stays open while the input is empty', fakeAsync(() => {
      const outcome = track(service.prompt('Why is the order cancelled?'));

      clickButton('Confirm');

      expect(outcome.settled).toBeFalse();
      expect(dialog()).not.toBeNull();
    }));

    it('treats whitespace as empty for a required prompt, then accepts real text', fakeAsync(() => {
      const outcome = track(service.prompt('Why is the order cancelled?'));

      type('   ');
      clickButton('Confirm');
      expect(outcome.settled).toBeFalse();

      type('Duplicate');
      clickButton('Confirm');
      expect(outcome).toEqual({ settled: true, value: 'Duplicate' });
    }));

    it('resolves an empty string for an optional prompt left empty', fakeAsync(() => {
      const outcome = track(service.prompt('Add a note', 'Note', { required: false }));

      clickButton('Confirm');

      expect(outcome).toEqual({ settled: true, value: '' });
      expect(dialog()).toBeNull();
    }));

    it('starts every prompt with an empty input', fakeAsync(() => {
      track(service.prompt('First question'));
      type('First answer');
      clickButton('Confirm');

      track(service.prompt('Second question'));
      settle();

      expect(host.querySelector<HTMLTextAreaElement>('.alert__input')!.value).toBe('');
    }));
  });

  describe('message dialogs', () => {
    const cases: Array<{ method: 'success' | 'error' | 'warning' | 'info'; title: string; icon: string }> = [
      { method: 'success', title: 'Success', icon: 'alert__icon--success' },
      { method: 'error', title: 'Error', icon: 'alert__icon--error' },
      { method: 'warning', title: 'Warning', icon: 'alert__icon--warning' },
      { method: 'info', title: 'Information', icon: 'alert__icon--info' }
    ];

    cases.forEach(({ method, title, icon }) => {
      it(`${method} shows its default title and icon and resolves true on OK`, fakeAsync(() => {
        const outcome = track(service[method]('Something happened'));

        expect(host.querySelector('.alert__title')!.textContent!.trim()).toBe(title);
        expect(host.querySelector('.alert__icon')!.classList).toContain(icon);
        expect(host.querySelector('.alert__message')!.textContent!.trim()).toBe('Something happened');
        expect(buttonTexts()).toEqual(['OK']);

        clickButton('OK');

        expect(outcome).toEqual({ settled: true, value: true });
        expect(dialog()).toBeNull();
      }));
    });

    it('uses a custom title', fakeAsync(() => {
      track(service.error('Could not save', 'Save failed'));

      expect(host.querySelector('.alert__title')!.textContent!.trim()).toBe('Save failed');
    }));
  });

  describe('show', () => {
    it('defaults to an info dialog with an OK button and a close button', fakeAsync(() => {
      const outcome = track(service.show({ message: 'Plain message' }));

      expect(host.querySelector('.alert__icon')!.classList).toContain('alert__icon--info');
      expect(host.querySelector('.alert__title')).toBeNull();
      expect(host.querySelector('.alert__close')).not.toBeNull();
      expect(buttonTexts()).toEqual(['OK']);

      clickButton('OK');
      expect(outcome).toEqual({ settled: true, value: true });
    }));

    it('resolves with the value of the clicked custom button', fakeAsync(() => {
      const outcome = track(service.show({
        message: 'Unsaved changes',
        buttons: [
          { text: 'Discard', type: 'danger', value: 'discard' },
          { text: 'Save', type: 'primary', value: 'save' }
        ]
      }));

      clickButton('Discard');

      expect(outcome).toEqual({ settled: true, value: 'discard' });
    }));

    it('cannot be dismissed with Escape when the close button is hidden', fakeAsync(() => {
      const outcome = track(service.show({ message: 'Read this', showCloseButton: false }));

      expect(host.querySelector('.alert__close')).toBeNull();
      pressEscape();

      expect(outcome.settled).toBeFalse();
      expect(dialog()).not.toBeNull();
    }));
  });
});
