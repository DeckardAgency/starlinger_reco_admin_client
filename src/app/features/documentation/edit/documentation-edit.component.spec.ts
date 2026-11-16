import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { environment } from '@env/environment';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { DocumentationEditComponent } from './documentation-edit.component';

describe('DocumentationEditComponent', () => {
  const PAGE_URL = `${environment.apiBaseUrl}${environment.apiPath}/documentations/5`;
  const LOAD_DELAY = 200;
  const page = { id: 5, title: 'Returns', content: 'How to return a part', category: 'orders', sortOrder: 2, isPublished: true };

  let fixture: ComponentFixture<DocumentationEditComponent>;
  let httpMock: HttpTestingController;
  let toast: jasmine.SpyObj<ToastService>;
  let host: HTMLElement;

  function saveButtons(): HTMLButtonElement[] {
    return Array.from(host.querySelectorAll<HTMLButtonElement>('button'))
      .filter(button => /^Save/.test((button.textContent ?? '').trim()));
  }

  function failLoad(): void {
    httpMock.expectOne(PAGE_URL).flush(null, { status: 500, statusText: 'Server Error' });
    tick(LOAD_DELAY);
    fixture.detectChanges();
  }

  beforeEach(() => {
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['show', 'success', 'error']);
    TestBed.configureTestingModule({
      imports: [DocumentationEditComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '5' })) } },
        { provide: ToastService, useValue: toast }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DocumentationEditComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => httpMock.verify());

  it('shows the form with the loaded page', fakeAsync(() => {
    httpMock.expectOne(PAGE_URL).flush(page);
    tick(LOAD_DELAY);
    fixture.detectChanges();

    expect(host.querySelector('form')).not.toBeNull();
    expect(host.querySelector('ui-load-error')).toBeNull();
    expect(saveButtons().every(button => !button.disabled)).toBeTrue();
  }));

  it('shows an error state with Retry and no form when the page cannot be loaded', fakeAsync(() => {
    failLoad();

    expect(toast.show).toHaveBeenCalledOnceWith({ message: 'Failed to load documentation', type: 'error' });
    expect(host.querySelector('ui-load-error .load-error__message')?.textContent)
      .toBe('The documentation page could not be loaded.');
    expect(host.querySelector('form')).toBeNull();
  }));

  it('keeps the save buttons disabled and sends nothing after a failed load', fakeAsync(() => {
    failLoad();

    expect(saveButtons().length).toBeGreaterThan(0);
    expect(saveButtons().every(button => button.disabled)).toBeTrue();

    fixture.componentInstance.saveDocumentation();

    httpMock.expectNone(request => request.method !== 'GET');
    expect(toast.show).toHaveBeenCalledTimes(1);
  }));

  it('loads the page again from the Retry button', fakeAsync(() => {
    failLoad();

    (host.querySelector('ui-load-error .load-error__retry') as HTMLButtonElement).click();
    httpMock.expectOne(PAGE_URL).flush(page);
    tick(LOAD_DELAY);
    fixture.detectChanges();

    expect(host.querySelector('ui-load-error')).toBeNull();
    expect(host.querySelector('form')).not.toBeNull();
    expect(fixture.componentInstance.documentationForm.value.title).toBe('Returns');
    expect(saveButtons().every(button => !button.disabled)).toBeTrue();
  }));
});
