import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ToastComponent, ToastType } from './toast.component';

describe('ToastComponent', () => {
  let fixture: ComponentFixture<ToastComponent>;
  let host: HTMLElement;
  let closed: jasmine.Spy;
  let actionClick: jasmine.Spy;

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(ToastComponent);
    host = fixture.nativeElement;
    closed = jasmine.createSpy('closed');
    actionClick = jasmine.createSpy('actionClick');
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentInstance.actionClick.subscribe(actionClick);
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ToastComponent],
      providers: [provideNoopAnimations()]
    });
  });

  it('renders title and message', fakeAsync(() => {
    create({ title: 'Saved', message: 'The product was saved.', duration: 0 });

    expect(host.querySelector('.ui-toast__title')!.textContent!.trim()).toBe('Saved');
    expect(host.querySelector('.ui-toast__message')!.textContent!.trim()).toBe('The product was saved.');
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
  }));

  (['success', 'error', 'warning', 'info'] as ToastType[]).forEach(type => {
    it(`marks a ${type} toast with its type class`, fakeAsync(() => {
      create({ type, message: 'Message', duration: 0 });

      expect(host.querySelector('.ui-toast')!.classList).toContain(`ui-toast--${type}`);
    }));
  });

  it('closes itself after the default five seconds', fakeAsync(() => {
    create({ message: 'Message' });

    tick(4999);
    expect(closed).not.toHaveBeenCalled();

    tick(1);
    expect(closed).toHaveBeenCalledTimes(1);
  }));

  it('closes itself after a custom duration', fakeAsync(() => {
    create({ message: 'Message', duration: 1200 });

    tick(1199);
    expect(closed).not.toHaveBeenCalled();

    tick(1);
    expect(closed).toHaveBeenCalledTimes(1);
  }));

  it('never closes itself when the duration is zero', fakeAsync(() => {
    create({ message: 'Message', duration: 0 });

    tick(60_000);

    expect(closed).not.toHaveBeenCalled();
  }));

  it('closes once when the close button is clicked before the timer ends', fakeAsync(() => {
    create({ message: 'Message' });

    tick(1000);
    host.querySelector<HTMLButtonElement>('.ui-toast__close')!.click();
    expect(closed).toHaveBeenCalledTimes(1);

    tick(10_000);
    expect(closed).toHaveBeenCalledTimes(1);
  }));

  it('hides the close button when configured', fakeAsync(() => {
    create({ message: 'Message', showClose: false, duration: 0 });

    expect(host.querySelector('.ui-toast__close')).toBeNull();
  }));

  it('emits the action and then closes when the action button is clicked', fakeAsync(() => {
    create({ message: 'Order archived', actionLabel: 'Undo', duration: 0 });

    const action = host.querySelector<HTMLButtonElement>('.ui-toast__action-btn')!;
    expect(action.textContent!.trim()).toBe('Undo');
    action.click();

    expect(actionClick).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);
  }));

  it('renders no action button without a label', fakeAsync(() => {
    create({ message: 'Message', duration: 0 });

    expect(host.querySelector('.ui-toast__action-btn')).toBeNull();
  }));

  it('does not emit after it is destroyed', fakeAsync(() => {
    create({ message: 'Message' });

    fixture.destroy();
    tick(10_000);

    expect(closed).not.toHaveBeenCalled();
  }));
});
