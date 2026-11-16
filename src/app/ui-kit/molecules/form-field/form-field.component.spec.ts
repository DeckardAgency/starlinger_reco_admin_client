import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormFieldComponent } from './form-field.component';

@Component({
  standalone: true,
  imports: [FormFieldComponent],
  template: `
    <ui-form-field [label]="label" [name]="name" [hint]="hint" [error]="error" [required]="required" [layout]="layout">
      <input type="text" class="projected" />
    </ui-form-field>
  `
})
class HostComponent {
  label = 'Surcharge';
  name = '';
  hint = '';
  error = '';
  required = false;
  layout: 'vertical' | 'horizontal' = 'vertical';
}

describe('FormFieldComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let hostComponent: HostComponent;
  let host: HTMLElement;

  function label(): HTMLLabelElement | null {
    return host.querySelector<HTMLLabelElement>('.ui-form-field__label');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    fixture = TestBed.createComponent(HostComponent);
    hostComponent = fixture.componentInstance;
    host = fixture.nativeElement;
  });

  it('renders the label and the projected control', () => {
    hostComponent.name = 'surcharge';
    fixture.detectChanges();

    expect(label()!.textContent).toContain('Surcharge');
    expect(host.querySelector('.ui-form-field__wrapper .projected')).not.toBeNull();
  });

  it('links the label to the named control', () => {
    hostComponent.name = 'surcharge';
    fixture.detectChanges();

    expect(label()!.getAttribute('for')).toBe('surcharge');
  });

  it('renders a field without a name', () => {
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(label()!.textContent).toContain('Surcharge');
  });

  it('renders no label element without a label', () => {
    hostComponent.label = '';
    fixture.detectChanges();

    expect(label()).toBeNull();
  });

  it('marks required fields', () => {
    hostComponent.name = 'surcharge';
    hostComponent.required = true;
    fixture.detectChanges();

    expect(host.querySelector('.ui-form-field__required')).not.toBeNull();
  });

  it('shows the hint, and the error instead of the hint when there is one', () => {
    hostComponent.name = 'surcharge';
    hostComponent.hint = 'In percent';
    fixture.detectChanges();
    expect(host.querySelector('.ui-form-field__hint')!.textContent!.trim()).toBe('In percent');
    expect(host.querySelector('.ui-form-field__error')).toBeNull();

    hostComponent.error = 'Surcharge is required';
    fixture.detectChanges();

    expect(host.querySelector('.ui-form-field__hint')).toBeNull();
    expect(host.querySelector('.ui-form-field__error')!.textContent!.trim()).toBe('Surcharge is required');
    expect(host.querySelector('.ui-form-field')!.classList).toContain('ui-form-field--error');
  });

  it('renders no message area without hint and error', () => {
    hostComponent.name = 'surcharge';
    fixture.detectChanges();

    expect(host.querySelector('.ui-form-field__messages')).toBeNull();
  });

  it('applies the horizontal layout with a fixed label width', () => {
    hostComponent.name = 'surcharge';
    hostComponent.layout = 'horizontal';
    fixture.detectChanges();

    expect(host.querySelector('.ui-form-field')!.classList).toContain('ui-form-field--horizontal');
    expect(label()!.style.width).toBe('133px');
  });
});
