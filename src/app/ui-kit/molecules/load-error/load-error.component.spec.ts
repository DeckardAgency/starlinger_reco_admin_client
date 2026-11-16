import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LoadErrorComponent } from './load-error.component';

describe('LoadErrorComponent', () => {
  let fixture: ComponentFixture<LoadErrorComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [LoadErrorComponent] });
    fixture = TestBed.createComponent(LoadErrorComponent);
    host = fixture.nativeElement;
  });

  it('announces the message as an alert', () => {
    fixture.componentRef.setInput('message', 'The orders could not be loaded.');
    fixture.detectChanges();

    const alert = host.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.querySelector('.load-error__message')!.textContent).toBe('The orders could not be loaded.');
  });

  it('shows a default message and a Retry button', () => {
    fixture.detectChanges();

    expect(host.querySelector('.load-error__message')!.textContent).toBe('The data could not be loaded.');
    expect(host.querySelector('.load-error__retry')!.textContent).toBe('Retry');
  });

  it('emits retry when the button is clicked', () => {
    const retry = jasmine.createSpy('retry');
    fixture.componentInstance.retry.subscribe(retry);
    fixture.detectChanges();

    (host.querySelector('.load-error__retry') as HTMLButtonElement).click();

    expect(retry).toHaveBeenCalledTimes(1);
  });
});
