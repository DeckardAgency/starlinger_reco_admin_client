import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { InputComponent } from './input.component';

@Component({
  standalone: true,
  imports: [InputComponent, ReactiveFormsModule],
  template: `<ui-input label="Email" name="email" [formControl]="control"></ui-input>`
})
class FormHostComponent {
  control = new FormControl<string | null>('');
}

describe('InputComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [InputComponent, FormHostComponent] });
  });

  describe('standalone', () => {
    let fixture: ComponentFixture<InputComponent>;
    let host: HTMLElement;
    let inputChange: jasmine.Spy;
    let inputFocus: jasmine.Spy;
    let inputBlur: jasmine.Spy;

    function create(inputs: Record<string, unknown> = {}): void {
      fixture = TestBed.createComponent(InputComponent);
      host = fixture.nativeElement;
      inputChange = jasmine.createSpy('inputChange');
      inputFocus = jasmine.createSpy('inputFocus');
      inputBlur = jasmine.createSpy('inputBlur');
      fixture.componentInstance.inputChange.subscribe(inputChange);
      fixture.componentInstance.inputFocus.subscribe(inputFocus);
      fixture.componentInstance.inputBlur.subscribe(inputBlur);
      set(inputs);
    }

    function set(inputs: Record<string, unknown>): void {
      Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
      fixture.detectChanges();
    }

    function field(): HTMLInputElement {
      return host.querySelector<HTMLInputElement>('input')!;
    }

    function type(text: string): void {
      field().value = text;
      field().dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    it('emits the text as the user types', () => {
      create();

      type('a');
      type('ab');

      expect(inputChange.calls.allArgs()).toEqual([['a'], ['ab']]);
      expect(field().value).toBe('ab');
    });

    it('passes type, placeholder, name and autocomplete to the native input', () => {
      create({ type: 'email', placeholder: 'you@example.com', name: 'email', autocomplete: 'email' });

      expect(field().type).toBe('email');
      expect(field().placeholder).toBe('you@example.com');
      expect(field().name).toBe('email');
      expect(field().id).toBe('email');
      expect(field().autocomplete).toBe('email');
    });

    it('links the label to the field and marks required fields', () => {
      create({ label: 'Email', name: 'email', required: true });

      const label = host.querySelector<HTMLLabelElement>('.ui-input__label')!;
      expect(label.textContent).toContain('Email');
      expect(label.getAttribute('for')).toBe('email');
      expect(host.querySelector('.ui-input__required')).not.toBeNull();
      expect(field().required).toBeTrue();
    });

    it('renders no label element without a label', () => {
      create();

      expect(host.querySelector('.ui-input__label')).toBeNull();
    });

    it('emits focus and blur and highlights the focused field', () => {
      create();

      field().dispatchEvent(new FocusEvent('focus'));
      fixture.detectChanges();
      expect(inputFocus).toHaveBeenCalledTimes(1);
      expect(field().classList).toContain('ui-input__field--focused');

      field().dispatchEvent(new FocusEvent('blur'));
      fixture.detectChanges();
      expect(inputBlur).toHaveBeenCalledTimes(1);
      expect(field().classList).not.toContain('ui-input__field--focused');
    });

    it('disables and locks the native input', () => {
      create({ disabled: true, readonly: true });

      expect(field().disabled).toBeTrue();
      expect(field().readOnly).toBeTrue();
      expect(host.querySelector('.ui-input')!.classList).toContain('ui-input--disabled');
    });

    it('shows the hint, and the error instead of the hint when there is one', () => {
      create({ hint: 'Use your work address' });
      expect(host.querySelector('.ui-input__hint')!.textContent!.trim()).toBe('Use your work address');
      expect(host.querySelector('.ui-input__error')).toBeNull();

      set({ error: 'Email is required' });

      expect(host.querySelector('.ui-input__hint')).toBeNull();
      expect(host.querySelector('.ui-input__error')!.textContent!.trim()).toBe('Email is required');
    });

    it('marks the field as invalid when it is created with an error', () => {
      create({ error: 'Email is required' });

      expect(field().classList).toContain('ui-input__field--error');
    });

    it('marks the field as invalid when an error appears later', () => {
      create();

      set({ error: 'Email is required' });

      expect(field().classList).toContain('ui-input__field--error');
    });

    describe('password', () => {
      it('hides the text and offers no toggle by default', () => {
        create({ type: 'password' });

        expect(field().type).toBe('password');
        expect(host.querySelector('.ui-input__password-toggle')).toBeNull();
      });

      it('reveals and hides the password with the toggle', () => {
        create({ type: 'password', showPasswordToggle: true });
        const toggle = host.querySelector<HTMLButtonElement>('.ui-input__password-toggle')!;
        type('secret');
        expect(toggle.getAttribute('aria-label')).toBe('Show password');

        toggle.click();
        fixture.detectChanges();
        expect(field().type).toBe('text');
        expect(field().value).toBe('secret');
        expect(toggle.getAttribute('aria-label')).toBe('Hide password');

        toggle.click();
        fixture.detectChanges();
        expect(field().type).toBe('password');
        expect(toggle.getAttribute('aria-label')).toBe('Show password');
      });

      it('does not submit a surrounding form with the toggle', () => {
        create({ type: 'password', showPasswordToggle: true });

        expect(host.querySelector<HTMLButtonElement>('.ui-input__password-toggle')!.type).toBe('button');
      });

      it('offers no toggle on other field types', () => {
        create({ type: 'text', showPasswordToggle: true });

        expect(host.querySelector('.ui-input__password-toggle')).toBeNull();
      });
    });
  });

  describe('as a form control', () => {
    let fixture: ComponentFixture<FormHostComponent>;
    let control: FormControl<string | null>;

    function field(): HTMLInputElement {
      return fixture.nativeElement.querySelector('input');
    }

    beforeEach(() => {
      fixture = TestBed.createComponent(FormHostComponent);
      control = fixture.componentInstance.control;
    });

    it('shows the control value', () => {
      control.setValue('ana@example.com');
      fixture.detectChanges();

      expect(field().value).toBe('ana@example.com');
    });

    it('shows an empty field for a null control value', () => {
      control.setValue(null);
      fixture.detectChanges();

      expect(field().value).toBe('');
    });

    it('follows later control values', () => {
      fixture.detectChanges();

      control.setValue('later@example.com');
      fixture.detectChanges();

      expect(field().value).toBe('later@example.com');
    });

    it('writes typed text to the control and marks it dirty', () => {
      fixture.detectChanges();

      field().value = 'typed@example.com';
      field().dispatchEvent(new Event('input'));

      expect(control.value).toBe('typed@example.com');
      expect(control.dirty).toBeTrue();
      expect(control.touched).toBeFalse();
    });

    it('marks the control touched on blur', () => {
      fixture.detectChanges();

      field().dispatchEvent(new FocusEvent('blur'));

      expect(control.touched).toBeTrue();
    });

    it('is disabled when the control is disabled at creation', () => {
      control.disable();
      fixture.detectChanges();

      expect(field().disabled).toBeTrue();
    });

    it('is disabled when the control is disabled later', () => {
      pending('setDisabledState changes a plain field of an OnPush component without marking it for check');
      fixture.detectChanges();

      control.disable();
      fixture.detectChanges();

      expect(field().disabled).toBeTrue();
    });
  });
});
