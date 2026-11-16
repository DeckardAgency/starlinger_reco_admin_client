import { Type } from '@angular/core';
import { ComponentFixture, TestBed, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { DebugElement } from '@angular/core';
import { of } from 'rxjs';

import { environment } from '@env/environment';
import { LoggerService } from '@core/services/logger.service';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { SelectComponent } from '@app/ui-kit/atoms/select/select.component';
import { ToggleComponent } from '@app/ui-kit/atoms/toggle/toggle.component';
import { TextEditorComponent } from '@shared/components/text-editor/text-editor.component';

/** Root of the versioned API, for example "/api/v1". */
export const API = `${environment.apiBaseUrl}${environment.apiPath}`;

/** IRI of a resource as the API expects it in request bodies. */
export const iri = (resource: string, id: number | string): string => `${environment.apiPath}/${resource}/${id}`;

/** Id of the record every edit-mode test loads. */
export const RECORD_ID = '7';

/** Id the API answers with when a record is created. */
export const CREATED_ID = 42;

/** Where a successful save leads. */
export type AfterSave = 'list' | 'created-edit' | 'stay';

export interface CrudEditConfig {
  /** Name used in the describe block. */
  name: string;
  component: Type<unknown>;
  /** API collection segment, for example "tax_types". */
  resource: string;
  /** Admin route prefix, for example "/admin/tax-types". */
  route: string;
  titles: { create: string; edit: string };
  /** Answers the option requests the screen sends when it opens. */
  lookups?: (http: HttpTestingController) => void;
  /** Record the API returns for RECORD_ID. */
  record: Record<string, unknown>;
  /** Answers follow-up requests the screen sends once the record is loaded. */
  afterLoad?: (http: HttpTestingController) => void;
  /** Text inputs by field label, as shown after the record is loaded. */
  loadedInputs: Record<string, string>;
  /** Selected option labels by field label, as shown after the record is loaded. */
  loadedSelections?: Record<string, string[]>;
  /** Enters a valid new record through the template. */
  fill: (page: EditPage) => void;
  /** Body expected for the record entered by fill(). */
  createBody: Record<string, unknown>;
  /** Body expected when the loaded record is saved unchanged. */
  updateBody: Record<string, unknown>;
  /** Messages shown when an empty form is saved. */
  requiredErrors: string[];
  saveErrorToast: string;
  /** Navigation after the primary Save button, when creating and when updating. */
  afterSave: { create: AfterSave; update: AfterSave };
  /** Navigation after "Save and continue"; absent when the screen has no such button. */
  afterSaveAndContinue?: { create: AfterSave; update: AfterSave };
  /** True when the header offers a discard button. */
  discard?: boolean;
  /** Keys the service may add to a POST as null without changing the created record. */
  nullableCreateExtras?: string[];
  /** True when an update that stays on the screen reloads the record. */
  reloadsAfterUpdate?: boolean;
  /** Set when the save navigation deviates from the expected behaviour; marks those tests pending. */
  navigationDefect?: string;
}

export interface EditTestContext {
  http: HttpTestingController;
  navigate: jasmine.Spy;
  toast: jasmine.SpyObj<ToastService>;
  logger: jasmine.SpyObj<LoggerService>;
}

/** Configures the testing module for one edit screen. The route id is read when the screen opens. */
export function configureEditScreen(component: Type<unknown>, routeParams: { id?: string }): EditTestContext {
  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'show']);
  const logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']);

  TestBed.configureTestingModule({
    imports: [component],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideNoopAnimations(),
      { provide: ActivatedRoute, useValue: { params: of(routeParams) } },
      { provide: ToastService, useValue: toast },
      { provide: LoggerService, useValue: logger }
    ]
  });

  const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  return { http: TestBed.inject(HttpTestingController), navigate, toast, logger };
}

/** Matches a request by method and exact URL, ignoring query parameters. */
export function expectRequest(http: HttpTestingController, method: string, url: string): TestRequest {
  return http.expectOne(req => req.method === method && req.url === url, `${method} ${url}`);
}

/** Answers every pending request for a URL, however many were sent. */
export function flushAll(http: HttpTestingController, method: string, url: string, body: unknown): TestRequest[] {
  const requests = http.match(req => req.method === method && req.url === url);
  requests.forEach(req => req.flush(body as object));
  return requests;
}

/** Page object for an edit screen. Its methods must run inside fakeAsync. */
export class EditPage<T = any> {
  constructor(readonly fixture: ComponentFixture<T>) {}

  get component(): T {
    return this.fixture.componentInstance;
  }

  private get root(): HTMLElement {
    return this.fixture.nativeElement as HTMLElement;
  }

  /** Runs change detection and settles template-driven form bindings. */
  detect(): void {
    this.fixture.detectChanges();
    tick();
    this.fixture.detectChanges();
  }

  title(): string {
    return this.root.querySelector('.detail-header__title')?.textContent?.trim() ?? '';
  }

  private field(label: string): DebugElement {
    const field = this.fixture.debugElement.queryAll(By.css('ui-form-field')).find(el => {
      const text = (el.nativeElement as HTMLElement).querySelector('.ui-form-field__label')?.textContent ?? '';
      return text.replace('*', '').trim() === label;
    });
    if (!field) {
      throw new Error(`No form field labelled "${label}"`);
    }
    return field;
  }

  hasField(label: string): boolean {
    try {
      this.field(label);
      return true;
    } catch {
      return false;
    }
  }

  input(label: string): HTMLInputElement {
    const input = (this.field(label).nativeElement as HTMLElement).querySelector('input:not([type=radio])');
    if (!input) {
      throw new Error(`Field "${label}" has no input`);
    }
    return input as HTMLInputElement;
  }

  /** Types into the input of a labelled field. */
  type(label: string, value: string): void {
    const input = this.input(label);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    this.detect();
  }

  private selectOf(label: string): DebugElement {
    return this.field(label).query(By.directive(SelectComponent));
  }

  /** Picks an option of a single ui-select. */
  select(label: string, value: string): void {
    this.selectOf(label).triggerEventHandler('selectChange', value);
    this.detect();
  }

  clearSelect(label: string): void {
    this.selectOf(label).triggerEventHandler('cleared');
    this.detect();
  }

  /** Sets the values of a multiple ui-select bound with ngModel. */
  selectMany(label: string, values: string[]): void {
    this.selectOf(label).triggerEventHandler('ngModelChange', values);
    this.detect();
  }

  /** Types into the search box of a searchable ui-select. */
  search(label: string, term: string): void {
    this.selectOf(label).triggerEventHandler('searchChange', term);
  }

  /** Option labels currently offered by a ui-select. */
  options(label: string): string[] {
    return (this.selectOf(label).componentInstance as SelectComponent).options().map(o => o.label);
  }

  /** Labels of the selected options shown in a ui-select. */
  selections(label: string): string[] {
    const pills = (this.selectOf(label).nativeElement as HTMLElement).querySelectorAll('.ui-select__pill > span');
    return Array.from(pills).map(p => p.textContent?.trim() ?? '');
  }

  private toggleOf(label: string): DebugElement {
    const toggle = this.fixture.debugElement
      .queryAll(By.directive(ToggleComponent))
      .find(el => (el.componentInstance as ToggleComponent).label === label);
    if (!toggle) {
      throw new Error(`No toggle labelled "${label}"`);
    }
    return toggle;
  }

  isToggled(label: string): boolean {
    return (this.toggleOf(label).componentInstance as ToggleComponent).checked;
  }

  toggle(label: string): void {
    const toggle = this.toggleOf(label);
    toggle.triggerEventHandler('toggleChange', !(toggle.componentInstance as ToggleComponent).checked);
    this.detect();
  }

  /** Switches to the tab with the given label. */
  openTab(label: string): void {
    const tab = Array.from(this.root.querySelectorAll<HTMLButtonElement>('.ui-tabs__tab'))
      .find(button => button.textContent?.trim() === label);
    if (!tab) {
      throw new Error(`No tab labelled "${label}"`);
    }
    tab.click();
    this.detect();
  }

  /** Emits new content from the rich text editor. */
  writeDescription(html: string): void {
    this.fixture.debugElement.query(By.directive(TextEditorComponent)).triggerEventHandler('contentChange', html);
    this.detect();
  }

  /** Selects files in the hidden document upload input. */
  chooseFiles(files: File[]): void {
    const input = this.root.querySelector<HTMLInputElement>('input[type=file]');
    if (!input) {
      throw new Error('No file input');
    }
    const transfer = new DataTransfer();
    files.forEach(file => transfer.items.add(file));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
    this.detect();
  }

  button(selector: string): HTMLButtonElement | null {
    return this.root.querySelector<HTMLButtonElement>(selector);
  }

  private click(selector: string): void {
    const button = this.button(selector);
    if (!button) {
      throw new Error(`No button matches "${selector}"`);
    }
    button.click();
    this.detect();
  }

  get saveButton(): HTMLButtonElement | null {
    return this.button('.detail-header__actions .btn--primary');
  }

  get saveAndContinueButton(): HTMLButtonElement | null {
    return this.button('.detail-header__actions .btn--outline');
  }

  get discardButton(): HTMLButtonElement | null {
    return this.button('.detail-header__actions .btn--secondary');
  }

  save(): void {
    this.click('.detail-header__actions .btn--primary');
  }

  saveAndContinue(): void {
    this.click('.detail-header__actions .btn--outline');
  }

  back(): void {
    this.click('.detail-header__left button');
  }

  discard(): void {
    this.click('.detail-header__actions .btn--secondary');
  }

  /** Text of the load-error state, or null when the form is shown. */
  loadError(): string | null {
    return this.root.querySelector('ui-load-error .load-error__message')?.textContent?.trim() ?? null;
  }

  retryLoad(): void {
    this.click('ui-load-error .load-error__retry');
  }

  mobileButtons(): HTMLButtonElement[] {
    return Array.from(this.root.querySelectorAll<HTMLButtonElement>('.mobile-footer__btn'));
  }

  /** Validation messages currently shown, in template order. */
  errors(): string[] {
    return Array.from(this.root.querySelectorAll('.ui-form-field__error')).map(e => e.textContent?.trim() ?? '');
  }

  /** Message shown under one field, or an empty string. */
  errorOf(label: string): string {
    return (this.field(label).nativeElement as HTMLElement).querySelector('.ui-form-field__error')?.textContent?.trim() ?? '';
  }

  /** Cell texts of every data table row on the screen. */
  tableRows(): string[][] {
    return Array.from(this.root.querySelectorAll('.data-table__row'))
      .map(row => Array.from(row.querySelectorAll('td')).map(cell => cell.textContent?.trim() ?? ''))
      .filter(cells => cells.length > 0);
  }
}

/**
 * Creates the screen, waits for debounced lookups and answers the opening requests.
 * In edit mode the record request is returned so tests can inspect it. Runs inside fakeAsync.
 */
export function openScreen<T>(
  config: Pick<CrudEditConfig, 'component' | 'resource' | 'lookups' | 'record' | 'afterLoad'>,
  ctx: EditTestContext,
  mode: 'create' | 'edit',
  record: Record<string, unknown> = config.record
): { page: EditPage<T>; recordRequest: TestRequest | null } {
  const fixture = TestBed.createComponent(config.component) as ComponentFixture<T>;
  const page = new EditPage<T>(fixture);
  fixture.detectChanges();
  tick(300);
  config.lookups?.(ctx.http);

  let recordRequest: TestRequest | null = null;
  if (mode === 'edit') {
    recordRequest = expectRequest(ctx.http, 'GET', `${API}/${config.resource}/${RECORD_ID}`);
    recordRequest.flush(record);
    config.afterLoad?.(ctx.http);
  }
  page.detect();
  return { page, recordRequest };
}

/** Router.navigate arguments expected for a save outcome, or null when the screen stays. */
export function expectedNavigation(config: Pick<CrudEditConfig, 'route'>, outcome: AfterSave): unknown[] | null {
  switch (outcome) {
    case 'list':
      return [`${config.route}/list`];
    case 'created-edit':
      return [config.route, CREATED_ID, 'edit'];
    default:
      return null;
  }
}
