import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ToastContainerComponent, ToastService } from './toast-container.component';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ToastService);
  });

  it('starts without toasts', () => {
    expect(service.toasts()).toEqual([]);
  });

  it('adds a toast with a generated id and default duration and close button', () => {
    const id = service.show({ type: 'info', message: 'Hello' });

    expect(id).toBeTruthy();
    expect(service.toasts()).toEqual([
      { id, type: 'info', message: 'Hello', duration: 5000, showClose: true }
    ]);
  });

  it('keeps explicit id, duration and close setting', () => {
    const id = service.show({ id: 'fixed', type: 'error', message: 'Failed', duration: 0, showClose: false });

    expect(id).toBe('fixed');
    expect(service.toasts()[0]).toEqual({ id: 'fixed', type: 'error', message: 'Failed', duration: 0, showClose: false });
  });

  it('gives every toast its own id and keeps insertion order', () => {
    const first = service.success('First');
    const second = service.success('Second');

    expect(first).not.toBe(second);
    expect(service.toasts().map(t => t.message)).toEqual(['First', 'Second']);
  });

  (['success', 'error', 'warning', 'info'] as const).forEach(type => {
    it(`${type} adds a toast of that type with title and duration`, () => {
      service[type]('Message', 'Title', 1500);

      expect(service.toasts()[0]).toEqual(jasmine.objectContaining({
        type,
        message: 'Message',
        title: 'Title',
        duration: 1500
      }));
    });
  });

  it('removes only the toast with the given id', () => {
    const first = service.info('First');
    service.info('Second');

    service.remove(first);

    expect(service.toasts().map(t => t.message)).toEqual(['Second']);
  });

  it('ignores an unknown id on remove', () => {
    service.info('First');

    service.remove('missing');

    expect(service.toasts().length).toBe(1);
  });

  it('clears all toasts', () => {
    service.info('First');
    service.error('Second');

    service.clear();

    expect(service.toasts()).toEqual([]);
  });
});

describe('ToastContainerComponent', () => {
  let service: ToastService;
  let fixture: ComponentFixture<ToastContainerComponent>;
  let host: HTMLElement;

  function messages(): string[] {
    return Array.from(host.querySelectorAll('.ui-toast__message')).map(el => el.textContent!.trim());
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ToastContainerComponent],
      providers: [provideNoopAnimations()]
    });
    service = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(ToastContainerComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('renders nothing without toasts', () => {
    expect(host.querySelectorAll('ui-toast').length).toBe(0);
  });

  it('renders a toast with its type, title and message', fakeAsync(() => {
    service.success('The product was saved.', 'Saved');
    fixture.detectChanges();

    expect(host.querySelector('.ui-toast')!.classList).toContain('ui-toast--success');
    expect(host.querySelector('.ui-toast__title')!.textContent!.trim()).toBe('Saved');
    expect(messages()).toEqual(['The product was saved.']);

    fixture.destroy();
  }));

  it('removes a toast after its default duration', fakeAsync(() => {
    service.info('Short lived');
    fixture.detectChanges();

    tick(4999);
    fixture.detectChanges();
    expect(messages()).toEqual(['Short lived']);

    tick(1);
    fixture.detectChanges();
    expect(messages()).toEqual([]);
    expect(service.toasts()).toEqual([]);
  }));

  it('removes each toast after its own duration', fakeAsync(() => {
    service.info('Quick', undefined, 1000);
    service.info('Slow', undefined, 3000);
    fixture.detectChanges();

    tick(1000);
    fixture.detectChanges();
    expect(messages()).toEqual(['Slow']);

    tick(2000);
    fixture.detectChanges();
    expect(messages()).toEqual([]);
  }));

  it('removes only the toast whose close button is clicked', fakeAsync(() => {
    service.info('First');
    service.info('Second');
    fixture.detectChanges();

    host.querySelectorAll<HTMLButtonElement>('.ui-toast__close')[0].click();
    fixture.detectChanges();

    expect(messages()).toEqual(['Second']);

    fixture.destroy();
  }));

  it('hides the close button of a toast created without one', fakeAsync(() => {
    service.show({ type: 'info', message: 'No close', showClose: false });
    fixture.detectChanges();

    expect(host.querySelector('.ui-toast__close')).toBeNull();

    fixture.destroy();
  }));

  it('removes all rendered toasts on clear', fakeAsync(() => {
    service.info('First');
    service.error('Second');
    fixture.detectChanges();

    service.clear();
    fixture.detectChanges();
    tick(10_000);

    expect(messages()).toEqual([]);
  }));

  it('keeps a toast with duration zero until it is dismissed', fakeAsync(() => {
    service.show({ type: 'error', message: 'Sticky', duration: 0 });
    fixture.detectChanges();

    tick(60_000);
    fixture.detectChanges();

    expect(messages()).toEqual(['Sticky']);

    fixture.destroy();
  }));

  it('places the container in the top right corner by default', () => {
    expect(host.querySelector('.ui-toast-container')!.classList).toContain('ui-toast-container--top-right');
  });
});
