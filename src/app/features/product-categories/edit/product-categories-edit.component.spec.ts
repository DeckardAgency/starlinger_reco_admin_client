import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { environment } from '@env/environment';
import { LoggerService } from '@core/services/logger.service';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { ProductCategoriesEditComponent } from './product-categories-edit.component';

const API = `${environment.apiBaseUrl}${environment.apiPath}`;
const CATEGORIES = `${API}/product_groups`;

type Json = Record<string, unknown>;

function apiCategory(overrides: Json = {}): Json {
  return {
    id: 5,
    name: 'Knives',
    productGroupCode: 'KN',
    description: 'Cutting parts',
    isActive: false,
    showOnHomepage: true,
    sortOrder: 4,
    metaTitle: 'Knives title',
    metaDescription: 'Knives description',
    metaKeywords: 'knife, blade',
    ...overrides
  };
}

describe('ProductCategoriesEditComponent', () => {
  let fixture: ComponentFixture<ProductCategoriesEditComponent>;
  let httpMock: HttpTestingController;
  let router: Router;
  let toast: ToastService;
  let logger: jasmine.SpyObj<LoggerService>;
  let root: HTMLElement;

  function create(id: string | null): void {
    logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']);
    TestBed.configureTestingModule({
      imports: [ProductCategoriesEditComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { params: of(id ? { id } : {}) } },
        { provide: LoggerService, useValue: logger }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    toast = TestBed.inject(ToastService);
    spyOn(toast, 'success');
    spyOn(toast, 'error');

    fixture = TestBed.createComponent(ProductCategoriesEditComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
  }

  function expectLoad(): TestRequest {
    return httpMock.expectOne({ method: 'GET', url: `${CATEGORIES}/5` });
  }

  function openExisting(category: Json = apiCategory()): void {
    create('5');
    expectLoad().flush(category);
    fixture.detectChanges();
  }

  function all<T extends Element = HTMLElement>(selector: string, within: Element = root): T[] {
    return Array.from(within.querySelectorAll<T>(selector));
  }

  function one<T extends Element = HTMLElement>(selector: string, within: Element = root): T {
    const found = within.querySelector<T>(selector);
    if (!found) {
      throw new Error(`No element matches ${selector}`);
    }
    return found;
  }

  function text(element: Element): string {
    return (element.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function click(element: HTMLElement): void {
    element.click();
    fixture.detectChanges();
  }

  function control<T extends HTMLElement = HTMLInputElement>(label: string): T {
    const field = all('ui-form-field').find(f => text(one('.ui-form-field__label', f)).replace(' *', '') === label);
    if (!field) {
      throw new Error(`No form field labelled "${label}"`);
    }
    return one<T>('input, textarea', field);
  }

  function type(label: string, value: string): void {
    const element = control<HTMLInputElement | HTMLTextAreaElement>(label);
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function saveButton(): HTMLButtonElement {
    return one<HTMLButtonElement>('.detail-header__actions .btn--primary');
  }

  function saveAndContinueButton(): HTMLButtonElement {
    return one<HTMLButtonElement>('.detail-header__actions .btn--outline');
  }

  function expectUpdate(): TestRequest {
    return httpMock.expectOne({ method: 'PATCH', url: `${CATEGORIES}/5` });
  }

  function expectCreate(): TestRequest {
    return httpMock.expectOne({ method: 'POST', url: CATEGORIES });
  }

  afterEach(() => {
    httpMock.verify();
  });

  describe('new category', () => {
    it('opens an empty form with the category active and requests nothing', () => {
      create(null);

      expect(text(one('.detail-header__title'))).toBe('New category');
      expect(control('Name').value).toBe('');
      expect(control('Code').value).toBe('');
      expect(control('Sort order').value).toBe('0');
      expect(control('Active').checked).toBeTrue();
      expect(control('Show on homepage').checked).toBeFalse();
    });

    it('treats the "new" route id as a new category', () => {
      create('new');

      expect(text(one('.detail-header__title'))).toBe('New category');
    });

    it('posts the entered values without an id', () => {
      create(null);

      type('Name', 'Belts');
      type('Code', 'BE');
      type('Description', 'Conveyor belts');
      type('Sort order', '7');
      click(control('Active'));
      click(control('Show on homepage'));
      type('Meta title', 'Belts title');
      type('Meta description', 'Belts description');
      type('Meta keywords', 'belt');
      click(saveButton());

      const request = expectCreate();
      expect(request.request.headers.get('Content-Type')).toBe('application/ld+json');
      expect(request.request.headers.get('Accept')).toBe('application/ld+json');
      expect(request.request.body).toEqual({
        name: 'Belts',
        productGroupCode: 'BE',
        description: 'Conveyor belts',
        isActive: false,
        showOnHomepage: true,
        sortOrder: 7,
        metaTitle: 'Belts title',
        metaDescription: 'Belts description',
        metaKeywords: 'belt'
      });
      request.flush(apiCategory({ id: 9, name: 'Belts' }));
    });

    it('posts the defaults for fields left untouched', () => {
      create(null);

      type('Name', 'Belts');
      click(saveButton());

      const request = expectCreate();
      expect(request.request.body).toEqual({
        name: 'Belts',
        productGroupCode: '',
        description: '',
        isActive: true,
        showOnHomepage: false,
        sortOrder: 0,
        metaTitle: '',
        metaDescription: '',
        metaKeywords: ''
      });
      request.flush(apiCategory({ id: 9, name: 'Belts' }));
    });

    it('opens the edit page of the created category after save', () => {
      create(null);

      type('Name', 'Belts');
      click(saveButton());
      expectCreate().flush(apiCategory({ id: 9, name: 'Belts' }));

      expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/product-categories', 9, 'edit']);
    });

    it('returns to the category list after save and continue', () => {
      create(null);

      type('Name', 'Belts');
      click(saveAndContinueButton());
      expectCreate().flush(apiCategory({ id: 9, name: 'Belts' }));

      expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/product-categories/list']);
    });

    it('does not send a category without a name', () => {
      create(null);

      click(saveButton());

      httpMock.expectNone({ method: 'POST', url: CATEGORIES });
      expect(toast.error).toHaveBeenCalledOnceWith('Please fix validation errors before saving');
      expect(text(one('.ui-form-field__error'))).toBe('Name is required');
    });

    it('does not send a category whose name is only spaces and sends a trimmed name', () => {
      create(null);

      type('Name', '   ');
      click(saveButton());
      httpMock.expectNone({ method: 'POST', url: CATEGORIES });

      type('Name', ' Belts ');
      expect(all('.ui-form-field__error').length).toBe(0);
      click(saveButton());

      const request = expectCreate();
      expect(request.request.body.name).toBe('Belts');
      request.flush(apiCategory({ id: 9, name: 'Belts' }));
    });

    it('reports a rejected create and keeps the entered values', () => {
      create(null);

      type('Name', 'Belts');
      click(saveButton());
      expectCreate().flush({ detail: 'name: This value is already used.' }, { status: 422, statusText: 'Unprocessable Entity' });
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save product category');
      expect(toast.success).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();
      expect(control('Name').value).toBe('Belts');
      expect(saveButton().disabled).toBeFalse();
    });
  });

  describe('existing category', () => {
    it('requests the category and shows a loading message until it arrives', () => {
      create('5');

      const request = expectLoad();
      expect(request.request.headers.get('Accept')).toBe('application/ld+json');
      expect(text(one('.form-card'))).toBe('Loading...');
      expect(root.querySelector('ui-form-field')).toBeNull();

      request.flush(apiCategory());
      fixture.detectChanges();

      expect(root.querySelector('ui-form-field')).not.toBeNull();
    });

    it('shows the loaded values in the form', () => {
      openExisting();

      expect(text(one('.detail-header__title'))).toBe('Edit category');
      expect(control('Name').value).toBe('Knives');
      expect(control('Code').value).toBe('KN');
      expect(control<HTMLTextAreaElement>('Description').value).toBe('Cutting parts');
      expect(control('Sort order').value).toBe('4');
      expect(control('Active').checked).toBeFalse();
      expect(control('Show on homepage').checked).toBeTrue();
      expect(control('Meta title').value).toBe('Knives title');
      expect(control<HTMLTextAreaElement>('Meta description').value).toBe('Knives description');
      expect(control('Meta keywords').value).toBe('knife, blade');
    });

    it('shows empty fields for values the API leaves out', () => {
      openExisting({ id: 5, name: 'Knives', productGroupCode: 'KN', sortOrder: 0 });

      expect(control<HTMLTextAreaElement>('Description').value).toBe('');
      expect(control('Meta title').value).toBe('');
      expect(control('Active').checked).toBeTrue();
      expect(control('Show on homepage').checked).toBeFalse();
    });

    it('sends the edited values as a merge patch to the category', () => {
      openExisting();

      type('Name', 'Knives and blades');
      type('Sort order', '12');
      click(control('Active'));
      click(saveAndContinueButton());

      const request = expectUpdate();
      expect(request.request.headers.get('Content-Type')).toBe('application/merge-patch+json');
      expect(request.request.headers.get('Accept')).toBe('application/ld+json');
      expect(request.request.body).toEqual(jasmine.objectContaining({
        name: 'Knives and blades',
        productGroupCode: 'KN',
        description: 'Cutting parts',
        isActive: true,
        showOnHomepage: true,
        sortOrder: 12,
        metaTitle: 'Knives title',
        metaDescription: 'Knives description',
        metaKeywords: 'knife, blade'
      }));
      request.flush(apiCategory());
    });

    it('sends zero when the sort order is not a number', () => {
      openExisting();

      type('Sort order', '');
      click(saveAndContinueButton());

      const request = expectUpdate();
      expect((request.request.body as Json)['sortOrder']).toBe(0);
      request.flush(apiCategory());
    });

    it('confirms the save, reloads the category and stays on the page', () => {
      openExisting();

      type('Name', 'Blades');
      click(saveButton());
      expectUpdate().flush(apiCategory({ name: 'Blades' }));
      expectLoad().flush(apiCategory({ name: 'Blades', productGroupCode: 'BL' }));
      fixture.detectChanges();

      expect(toast.success).toHaveBeenCalledOnceWith('Saved successfully');
      expect(router.navigate).not.toHaveBeenCalled();
      expect(control('Code').value).toBe('BL');
    });

    it('returns to the category list after save and continue', () => {
      openExisting();

      click(saveAndContinueButton());
      expectUpdate().flush(apiCategory());

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/product-categories/list']);
    });

    it('disables both save buttons while the request is running', () => {
      openExisting();

      click(saveAndContinueButton());

      expect(saveButton().disabled).toBeTrue();
      expect(saveAndContinueButton().disabled).toBeTrue();

      expectUpdate().flush(apiCategory());
      fixture.detectChanges();

      expect(saveButton().disabled).toBeFalse();
      expect(saveAndContinueButton().disabled).toBeFalse();
    });

    it('reports a rejected update and stays on the page', () => {
      openExisting();

      click(saveAndContinueButton());
      expectUpdate().flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to save product category');
      expect(toast.success).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();
      expect(saveButton().disabled).toBeFalse();
    });

    it('tells the user when the category cannot be loaded', () => {
      create('5');

      expectLoad().flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalledOnceWith('Failed to load product category');
      expect(text(one('ui-load-error .load-error__message'))).toBe('The product category could not be loaded.');
      expect(all('.form-card').length).toBe(0);
      expect(saveButton().disabled).toBeTrue();
      expect(saveAndContinueButton().disabled).toBeTrue();
    });

    it('loads the category again from the Retry button', () => {
      create('5');
      expectLoad().flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      click(one('ui-load-error .load-error__retry'));
      expectLoad().flush(apiCategory());
      fixture.detectChanges();

      expect(all('ui-load-error').length).toBe(0);
      expect(saveButton().disabled).toBeFalse();
    });

    it('returns to the category list from the back button without saving', () => {
      openExisting();

      type('Name', 'Changed');
      click(one('.detail-header__left button'));

      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin/product-categories/list']);
    });
  });
});
