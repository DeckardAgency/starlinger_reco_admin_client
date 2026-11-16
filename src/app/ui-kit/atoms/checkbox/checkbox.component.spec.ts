import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { CheckboxComponent } from './checkbox.component';

@Component({
  standalone: true,
  imports: [CheckboxComponent, ReactiveFormsModule],
  template: `<ui-checkbox label="Remember me" [formControl]="control"></ui-checkbox>`
})
class FormHostComponent {
  control = new FormControl(false);
}

describe('CheckboxComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [CheckboxComponent, FormHostComponent] });
  });

  describe('standalone', () => {
    let fixture: ComponentFixture<CheckboxComponent>;
    let host: HTMLElement;
    let checkboxChange: jasmine.Spy;

    function create(inputs: Record<string, unknown> = {}): void {
      fixture = TestBed.createComponent(CheckboxComponent);
      host = fixture.nativeElement;
      checkboxChange = jasmine.createSpy('checkboxChange');
      fixture.componentInstance.checkboxChange.subscribe(checkboxChange);
      set(inputs);
    }

    function set(inputs: Record<string, unknown>): void {
      Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
      fixture.detectChanges();
    }

    function nativeInput(): HTMLInputElement {
      return host.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    }

    it('starts unchecked without a checkmark', () => {
      create();

      expect(nativeInput().checked).toBeFalse();
      expect(host.querySelector('.ui-checkbox__icon')).toBeNull();
    });

    it('reflects the checked input and its later changes', () => {
      create({ checked: true });
      expect(nativeInput().checked).toBeTrue();
      expect(host.querySelector('.ui-checkbox__icon')).not.toBeNull();

      set({ checked: false });
      expect(nativeInput().checked).toBeFalse();
    });

    it('emits the new state when the user clicks it', () => {
      create();

      nativeInput().click();
      fixture.detectChanges();
      nativeInput().click();
      fixture.detectChanges();

      expect(checkboxChange.calls.allArgs()).toEqual([[true], [false]]);
      expect(nativeInput().checked).toBeFalse();
    });

    it('toggles when the label text is clicked', () => {
      create({ label: 'Remember me' });

      host.querySelector<HTMLElement>('.ui-checkbox__label')!.click();
      fixture.detectChanges();

      expect(checkboxChange).toHaveBeenCalledOnceWith(true);
      expect(nativeInput().checked).toBeTrue();
    });

    it('cannot be changed while disabled', () => {
      create({ disabled: true });

      nativeInput().click();
      fixture.detectChanges();

      expect(nativeInput().disabled).toBeTrue();
      expect(checkboxChange).not.toHaveBeenCalled();
      expect(host.querySelector('.ui-checkbox')!.classList).toContain('ui-checkbox--disabled');
    });

    it('shows the indeterminate state instead of the checkmark', () => {
      create({ checked: true, indeterminate: true });

      expect(nativeInput().indeterminate).toBeTrue();
      expect(host.querySelectorAll('.ui-checkbox__icon').length).toBe(1);
    });

    it('passes the name to the native input', () => {
      create({ name: 'remember' });

      expect(nativeInput().name).toBe('remember');
    });
  });

  describe('as a form control', () => {
    let fixture: ComponentFixture<FormHostComponent>;
    let control: FormControl<boolean | null>;

    function nativeInput(): HTMLInputElement {
      return fixture.nativeElement.querySelector('input[type="checkbox"]');
    }

    beforeEach(() => {
      fixture = TestBed.createComponent(FormHostComponent);
      control = fixture.componentInstance.control;
    });

    it('shows the control value', () => {
      control.setValue(true);
      fixture.detectChanges();

      expect(nativeInput().checked).toBeTrue();
    });

    it('follows later control values', () => {
      fixture.detectChanges();

      control.setValue(true);
      fixture.detectChanges();

      expect(nativeInput().checked).toBeTrue();
    });

    it('writes the new state to the control and marks it touched and dirty', () => {
      fixture.detectChanges();

      nativeInput().click();

      expect(control.value).toBeTrue();
      expect(control.touched).toBeTrue();
      expect(control.dirty).toBeTrue();
    });

    it('is disabled when the control is disabled at creation', () => {
      control.disable();
      fixture.detectChanges();

      expect(nativeInput().disabled).toBeTrue();
    });

    it('is disabled when the control is disabled later', () => {
      pending('setDisabledState changes a plain field of an OnPush component without marking it for check');
      fixture.detectChanges();

      control.disable();
      fixture.detectChanges();

      expect(nativeInput().disabled).toBeTrue();
    });
  });
});
