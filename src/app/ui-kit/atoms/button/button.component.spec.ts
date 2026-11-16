import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ButtonComponent } from './button.component';

describe('ButtonComponent', () => {
  let fixture: ComponentFixture<ButtonComponent>;
  let host: HTMLElement;
  let clicked: jasmine.Spy;

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(ButtonComponent);
    host = fixture.nativeElement;
    clicked = jasmine.createSpy('clicked');
    fixture.componentInstance.clicked.subscribe(clicked);
    set(inputs);
  }

  function set(inputs: Record<string, unknown>): void {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  function button(): HTMLButtonElement {
    return host.querySelector<HTMLButtonElement>('button')!;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ButtonComponent] });
  });

  it('emits the click event', () => {
    create();

    button().click();

    expect(clicked).toHaveBeenCalledTimes(1);
    expect(clicked.calls.mostRecent().args[0]).toBeInstanceOf(MouseEvent);
  });

  it('is a plain button by default so it does not submit forms', () => {
    create();

    expect(button().type).toBe('button');
  });

  it('can be a submit button', () => {
    create({ type: 'submit' });

    expect(button().type).toBe('submit');
  });

  it('does not emit while disabled', () => {
    create({ disabled: true });

    expect(button().disabled).toBeTrue();
    fixture.componentInstance.onClick(new MouseEvent('click'));

    expect(clicked).not.toHaveBeenCalled();
  });

  it('shows a spinner and does not emit while loading', () => {
    create({ loading: true });

    expect(button().disabled).toBeTrue();
    expect(host.querySelector('.ui-button__spinner')).not.toBeNull();
    fixture.componentInstance.onClick(new MouseEvent('click'));

    expect(clicked).not.toHaveBeenCalled();
  });

  it('is usable again after loading ends', () => {
    create({ loading: true });

    set({ loading: false });
    button().click();

    expect(host.querySelector('.ui-button__spinner')).toBeNull();
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('applies variant, size and full width', () => {
    create({ variant: 'danger', size: 'lg', fullWidth: true });

    expect(button().classList).toContain('ui-button--danger');
    expect(button().classList).toContain('ui-button--lg');
    expect(button().classList).toContain('ui-button--full-width');
  });
});
