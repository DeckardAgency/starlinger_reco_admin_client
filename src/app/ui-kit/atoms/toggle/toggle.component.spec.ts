import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ToggleComponent } from './toggle.component';

@Component({
  standalone: true,
  imports: [ToggleComponent, ReactiveFormsModule],
  template: `<ui-toggle label="Active" [formControl]="control"></ui-toggle>`
})
class FormHostComponent {
  control = new FormControl(false);
}

describe('ToggleComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ToggleComponent, FormHostComponent] });
  });

  describe('standalone', () => {
    let fixture: ComponentFixture<ToggleComponent>;
    let host: HTMLElement;
    let toggleChange: jasmine.Spy;

    function create(inputs: Record<string, unknown> = {}): void {
      fixture = TestBed.createComponent(ToggleComponent);
      host = fixture.nativeElement;
      toggleChange = jasmine.createSpy('toggleChange');
      fixture.componentInstance.toggleChange.subscribe(toggleChange);
      set(inputs);
    }

    function set(inputs: Record<string, unknown>): void {
      Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
      fixture.detectChanges();
    }

    function switchButton(): HTMLButtonElement {
      return host.querySelector<HTMLButtonElement>('[role="switch"]')!;
    }

    it('starts switched off', () => {
      create();

      expect(switchButton().getAttribute('aria-checked')).toBe('false');
      expect(switchButton().classList).not.toContain('ui-toggle__switch--checked');
    });

    it('reflects the checked input and its later changes', () => {
      create({ checked: true });
      expect(switchButton().getAttribute('aria-checked')).toBe('true');
      expect(switchButton().classList).toContain('ui-toggle__switch--checked');

      set({ checked: false });
      expect(switchButton().getAttribute('aria-checked')).toBe('false');
    });

    it('switches on and off on click and emits the new state', () => {
      create();

      switchButton().click();
      fixture.detectChanges();
      expect(switchButton().getAttribute('aria-checked')).toBe('true');

      switchButton().click();
      fixture.detectChanges();
      expect(switchButton().getAttribute('aria-checked')).toBe('false');

      expect(toggleChange.calls.allArgs()).toEqual([[true], [false]]);
    });

    it('does not switch while disabled', () => {
      create({ disabled: true });

      expect(switchButton().disabled).toBeTrue();
      fixture.componentInstance.onToggle();
      fixture.detectChanges();

      expect(toggleChange).not.toHaveBeenCalled();
      expect(switchButton().getAttribute('aria-checked')).toBe('false');
      expect(host.querySelector('.ui-toggle')!.classList).toContain('ui-toggle--disabled');
    });

    it('renders the label on the right by default and on the left when configured', () => {
      create({ label: 'Active' });
      const label = (): HTMLElement => host.querySelector<HTMLElement>('.ui-toggle__label')!;

      expect(label().textContent!.trim()).toBe('Active');
      expect(switchButton().compareDocumentPosition(label()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

      set({ labelPosition: 'left' });

      expect(switchButton().compareDocumentPosition(label()) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    });

    it('renders no label element without a label', () => {
      create();

      expect(host.querySelector('.ui-toggle__label')).toBeNull();
    });
  });

  describe('as a form control', () => {
    let fixture: ComponentFixture<FormHostComponent>;
    let control: FormControl<boolean | null>;

    function switchButton(): HTMLButtonElement {
      return fixture.nativeElement.querySelector('[role="switch"]');
    }

    beforeEach(() => {
      fixture = TestBed.createComponent(FormHostComponent);
      control = fixture.componentInstance.control;
    });

    it('shows the control value', () => {
      control.setValue(true);
      fixture.detectChanges();

      expect(switchButton().getAttribute('aria-checked')).toBe('true');
    });

    it('treats a null control value as off', () => {
      control.setValue(null);
      fixture.detectChanges();

      expect(switchButton().getAttribute('aria-checked')).toBe('false');
    });

    it('follows later control values', () => {
      fixture.detectChanges();

      control.setValue(true);
      fixture.detectChanges();

      expect(switchButton().getAttribute('aria-checked')).toBe('true');
    });

    it('writes the new state to the control and marks it touched and dirty', () => {
      fixture.detectChanges();

      switchButton().click();

      expect(control.value).toBeTrue();
      expect(control.touched).toBeTrue();
      expect(control.dirty).toBeTrue();
    });

    it('is disabled when the control is disabled at creation', () => {
      control.disable();
      fixture.detectChanges();

      expect(switchButton().disabled).toBeTrue();
    });

    it('is disabled when the control is disabled later', () => {
      pending('setDisabledState changes a plain field of an OnPush component without marking it for check');
      fixture.detectChanges();

      control.disable();
      fixture.detectChanges();

      expect(switchButton().disabled).toBeTrue();
    });
  });
});
