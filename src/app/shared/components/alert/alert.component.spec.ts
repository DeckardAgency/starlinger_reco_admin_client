import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { AlertService } from '@services/alert.service';
import { AlertComponent } from './alert.component';

describe('AlertComponent', () => {
  let fixture: ComponentFixture<AlertComponent>;
  let alerts: AlertService;

  /** Records how a dialog promise settles; `settled` stays false while the dialog is open. */
  function track(promise: Promise<unknown>): { settled: boolean; value?: unknown } {
    const result: { settled: boolean; value?: unknown } = { settled: false };
    promise.then(value => {
      result.settled = true;
      result.value = value;
    });
    fixture.detectChanges();
    flushMicrotasks();
    fixture.detectChanges();
    return result;
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function dialog(): HTMLElement | null {
    return el().querySelector('.alert');
  }

  function text(selector: string): string {
    return el().querySelector(selector)!.textContent!.trim();
  }

  function buttons(): HTMLButtonElement[] {
    return Array.from(el().querySelectorAll<HTMLButtonElement>('.alert__button'));
  }

  function clickButton(label: string): void {
    const button = buttons().find(candidate => candidate.textContent!.trim() === label);
    if (!button) {
      throw new Error(`No button labelled ${label}`);
    }
    button.click();
    settle();
  }

  function settle(): void {
    fixture.detectChanges();
    flushMicrotasks();
    fixture.detectChanges();
  }

  function type(value: string): void {
    const input = el().querySelector<HTMLTextAreaElement>('.alert__input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    settle();
  }

  function pressEscape(): void {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    settle();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AlertComponent],
      providers: [provideNoopAnimations()]
    });
    fixture = TestBed.createComponent(AlertComponent);
    alerts = TestBed.inject(AlertService);
    fixture.detectChanges();
  });

  it('shows nothing until an alert is requested', () => {
    expect(el().querySelector('.alert-overlay')).toBeNull();
  });

  describe('confirm', () => {
    it('shows the message, the title and the Cancel and Confirm buttons', fakeAsync(() => {
      track(alerts.confirm('Delete this product?', 'Delete product'));

      expect(dialog()!.getAttribute('role')).toBe('alertdialog');
      expect(text('.alert__title')).toBe('Delete product');
      expect(text('.alert__message')).toBe('Delete this product?');
      expect(buttons().map(button => button.textContent!.trim())).toEqual(['Cancel', 'Confirm']);
      expect(buttons()[0].classList).toContain('alert__button--secondary');
      expect(buttons()[1].classList).toContain('alert__button--primary');
      expect(el().querySelector('.alert__icon')!.classList).toContain('alert__icon--confirm');
      expect(el().querySelector('.alert__input')).toBeNull();
    }));

    it('uses "Confirm" as the default title', fakeAsync(() => {
      track(alerts.confirm('Continue?'));

      expect(text('.alert__title')).toBe('Confirm');
    }));

    it('resolves true and closes on Confirm', fakeAsync(() => {
      const result = track(alerts.confirm('Continue?'));
      expect(result.settled).toBeFalse();

      clickButton('Confirm');

      expect(result).toEqual({ settled: true, value: true });
      expect(dialog()).toBeNull();
    }));

    it('resolves false and closes on Cancel', fakeAsync(() => {
      const result = track(alerts.confirm('Continue?'));

      clickButton('Cancel');

      expect(result).toEqual({ settled: true, value: false });
      expect(dialog()).toBeNull();
    }));

    it('resolves false on the close button', fakeAsync(() => {
      const result = track(alerts.confirm('Continue?'));

      el().querySelector<HTMLButtonElement>('.alert__close')!.click();
      settle();

      expect(result).toEqual({ settled: true, value: false });
      expect(dialog()).toBeNull();
    }));

    it('resolves false on Escape', fakeAsync(() => {
      const result = track(alerts.confirm('Continue?'));

      pressEscape();

      expect(result).toEqual({ settled: true, value: false });
      expect(dialog()).toBeNull();
    }));

    it('resolves false on a click on the overlay', fakeAsync(() => {
      const result = track(alerts.confirm('Continue?'));

      el().querySelector<HTMLElement>('.alert-overlay')!.click();
      settle();

      expect(result).toEqual({ settled: true, value: false });
      expect(dialog()).toBeNull();
    }));

    it('stays open on a click inside the dialog', fakeAsync(() => {
      const result = track(alerts.confirm('Continue?'));

      el().querySelector<HTMLElement>('.alert__message')!.click();
      settle();

      expect(result.settled).toBeFalse();
      expect(dialog()).not.toBeNull();
    }));
  });

  describe('prompt', () => {
    it('shows a text input with the placeholder and the confirm label', fakeAsync(() => {
      track(alerts.prompt('Why is the order cancelled?', 'Cancel order', { placeholder: 'Reason', confirmText: 'Cancel order' }));

      const input = el().querySelector<HTMLTextAreaElement>('.alert__input')!;
      expect(input.placeholder).toBe('Reason');
      expect(input.value).toBe('');
      expect(text('.alert__title')).toBe('Cancel order');
      expect(text('.alert__message')).toBe('Why is the order cancelled?');
      expect(buttons().map(button => button.textContent!.trim())).toEqual(['Cancel', 'Cancel order']);
    }));

    it('uses "Input required" and "Confirm" by default', fakeAsync(() => {
      track(alerts.prompt('Reason?'));

      expect(text('.alert__title')).toBe('Input required');
      expect(buttons().map(button => button.textContent!.trim())).toEqual(['Cancel', 'Confirm']);
      expect(el().querySelector<HTMLTextAreaElement>('.alert__input')!.placeholder).toBe('');
    }));

    it('resolves with the trimmed text on Confirm', fakeAsync(() => {
      const result = track(alerts.prompt('Reason?'));

      type('  Out of stock  ');
      clickButton('Confirm');

      expect(result).toEqual({ settled: true, value: 'Out of stock' });
      expect(dialog()).toBeNull();
    }));

    it('resolves null on Cancel even when text was entered', fakeAsync(() => {
      const result = track(alerts.prompt('Reason?'));

      type('Out of stock');
      clickButton('Cancel');

      expect(result).toEqual({ settled: true, value: null });
      expect(dialog()).toBeNull();
    }));

    it('resolves null on Escape', fakeAsync(() => {
      const result = track(alerts.prompt('Reason?'));

      type('Out of stock');
      pressEscape();

      expect(result).toEqual({ settled: true, value: null });
    }));

    it('stays open when a required prompt is confirmed empty', fakeAsync(() => {
      const result = track(alerts.prompt('Reason?'));

      clickButton('Confirm');

      expect(result.settled).toBeFalse();
      expect(dialog()).not.toBeNull();
    }));

    it('stays open when a required prompt is confirmed with only spaces', fakeAsync(() => {
      const result = track(alerts.prompt('Reason?', undefined, { required: true }));

      type('   ');
      clickButton('Confirm');

      expect(result.settled).toBeFalse();
      expect(dialog()).not.toBeNull();

      type('Damaged');
      clickButton('Confirm');

      expect(result).toEqual({ settled: true, value: 'Damaged' });
    }));

    it('resolves with an empty string when an optional prompt is confirmed empty', fakeAsync(() => {
      const result = track(alerts.prompt('Note?', 'Add note', { required: false }));

      clickButton('Confirm');

      expect(result).toEqual({ settled: true, value: '' });
      expect(dialog()).toBeNull();
    }));

    it('starts the next prompt with an empty input', fakeAsync(() => {
      track(alerts.prompt('First?'));
      type('first answer');
      clickButton('Confirm');

      track(alerts.prompt('Second?'));

      expect(el().querySelector<HTMLTextAreaElement>('.alert__input')!.value).toBe('');
    }));
  });

  describe('message alerts', () => {
    const kinds: Array<['success' | 'error' | 'warning' | 'info', string]> = [
      ['success', 'Success'],
      ['error', 'Error'],
      ['warning', 'Warning'],
      ['info', 'Information']
    ];

    kinds.forEach(([kind, defaultTitle]) => {
      it(`shows a ${kind} alert with its default title and resolves true on OK`, fakeAsync(() => {
        const result = track(alerts[kind]('Something happened'));

        expect(text('.alert__title')).toBe(defaultTitle);
        expect(text('.alert__message')).toBe('Something happened');
        expect(el().querySelector('.alert__icon')!.classList).toContain(`alert__icon--${kind}`);
        expect(buttons().map(button => button.textContent!.trim())).toEqual(['OK']);

        clickButton('OK');

        expect(result).toEqual({ settled: true, value: true });
        expect(dialog()).toBeNull();
      }));
    });

    it('uses a custom title', fakeAsync(() => {
      track(alerts.error('The order could not be saved', 'Save failed'));

      expect(text('.alert__title')).toBe('Save failed');
    }));

    it('renders the message as text, not as HTML', fakeAsync(() => {
      track(alerts.error('<img src="about:blank" onerror="window.__alertXss = true"><b>bold</b>'));

      expect(el().querySelector('.alert__message img')).toBeNull();
      expect(el().querySelector('.alert__message b')).toBeNull();
      expect(text('.alert__message')).toBe('<img src="about:blank" onerror="window.__alertXss = true"><b>bold</b>');
    }));
  });

  describe('custom alerts', () => {
    it('resolves with the value of the clicked button', fakeAsync(() => {
      const result = track(alerts.show({
        message: 'Unsaved changes',
        type: 'warning',
        buttons: [
          { text: 'Discard', type: 'danger', value: 'discard' },
          { text: 'Save', type: 'primary', value: 'save' }
        ]
      }));

      expect(buttons()[0].classList).toContain('alert__button--danger');
      clickButton('Discard');

      expect(result).toEqual({ settled: true, value: 'discard' });
    }));

    it('shows an OK button, the info icon and no title by default', fakeAsync(() => {
      track(alerts.show({ message: 'Plain message' }));

      expect(el().querySelector('.alert__title')).toBeNull();
      expect(el().querySelector('.alert__icon')!.classList).toContain('alert__icon--info');
      expect(buttons().map(button => button.textContent!.trim())).toEqual(['OK']);
      expect(el().querySelector('.alert__close')).not.toBeNull();
    }));

    it('cannot be dismissed without a button when the close button is turned off', fakeAsync(() => {
      const result = track(alerts.show({ message: 'Choose one', showCloseButton: false }));

      expect(el().querySelector('.alert__close')).toBeNull();
      pressEscape();

      expect(result.settled).toBeFalse();
      expect(dialog()).not.toBeNull();
    }));
  });

  it('ignores Escape while no alert is open', fakeAsync(() => {
    pressEscape();

    expect(dialog()).toBeNull();
  }));
});
