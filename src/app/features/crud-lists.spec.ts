import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';

import { AlertService } from '@services/alert.service';
import { LoggerService } from '@core/services/logger.service';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';

import {
  CRUD_LISTS,
  CrudListConfig,
  CrudListHarness,
  FIRST_ROW_ID,
  PAGE_SIZE,
  apiUrl,
  page,
  paramsOf
} from './crud-lists.testing';

interface ListContext {
  list: CrudListHarness;
  httpMock: HttpTestingController;
  navigate: jasmine.Spy;
  confirm: jasmine.Spy;
  alertError: jasmine.Spy;
  toastError: jasmine.Spy;
}

const NO_CONTENT = { status: 204, statusText: 'No Content' };
const SERVER_ERROR = { status: 500, statusText: 'Server Error' };
const FIRST_PAGE = { page: '1', itemsPerPage: String(PAGE_SIZE) };

function setUp(config: CrudListConfig): ListContext {
  localStorage.clear();
  TestBed.configureTestingModule({
    imports: [config.component],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: LoggerService, useValue: jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']) }
    ]
  });
  const alertService = TestBed.inject(AlertService);
  return {
    list: new CrudListHarness(config),
    httpMock: TestBed.inject(HttpTestingController),
    navigate: spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true),
    confirm: spyOn(alertService, 'confirm'),
    alertError: spyOn(alertService, 'error').and.resolveTo(true),
    toastError: spyOn(TestBed.inject(ToastService), 'error').and.returnValue('toast-id')
  };
}

function tearDown(ctx: ListContext): void {
  ctx.httpMock.verify();
  localStorage.clear();
}

function configOf(name: string): CrudListConfig {
  const config = CRUD_LISTS.find(c => c.name === name);
  if (!config) {
    throw new Error(`No list configuration named ${name}`);
  }
  return config;
}

CRUD_LISTS.forEach(config => {
  describe(`${config.name} list`, () => {
    let ctx: ListContext;
    let list: CrudListHarness;
    const [firstRow, secondRow] = config.rows;
    const manyRows = () => page(config.rows, 45);
    const paginated = config.paginated !== false;
    /** Query of a plain first load: paging parameters only where the API pages the collection. */
    const FIRST_LOAD: Record<string, string> = paginated ? FIRST_PAGE : {};

    beforeEach(() => {
      ctx = setUp(config);
      list = ctx.list;
    });

    afterEach(() => tearDown(ctx));

    describe('loading', () => {
      it('requests the first page without an order and renders the rows', () => {
        list.create();
        const req = list.expectLoad();

        expect(req.request.url).toBe(apiUrl(config.resource));
        expect(paramsOf(req)).toEqual(FIRST_LOAD);
        expect(req.request.headers.get('Accept')).toBe('application/ld+json');

        list.respond(req);

        expect(list.headerTexts()).toEqual(config.headers);
        expect(list.rowElements().length).toBe(2);
        expect(list.rowTexts(0)).toEqual(config.rendered);
      });

      it('shows the total from the response', () => {
        list.start(manyRows());

        expect(list.footerInfo()).toBe(paginated ? 'Showing 1 to 30 from 45 results' : 'Showing 1 to 45 from 45 results');
        expect(list.headerCount()).toBe(config.showsCount ? '45' : null);
      });

      it('is in the loading state until the response arrives', () => {
        list.create();

        expect(list.isLoading()).toBeTrue();
        if (config.loadingText) {
          expect(list.containerText()).toBe(config.loadingText);
          expect(list.hasTable()).toBeFalse();
        }

        list.respond(list.expectLoad());

        expect(list.isLoading()).toBeFalse();
        expect(list.hasTable()).toBeTrue();
        if (config.loadingText) {
          expect(list.containerText()).not.toContain(config.loadingText);
        }
      });

      it('shows the empty state for an empty collection', () => {
        list.start(page([]));

        expect(list.rowElements().length).toBe(0);
        expect(list.containerText()).toContain(config.emptyText);
        expect(list.footerInfo()).toBe('');
        expect(list.headerCount()).toBe(config.showsCount ? '0' : null);
      });

      it('shows a load error instead of the empty state when the first load fails', () => {
        list.create();
        list.fail(list.expectLoad());

        expect(list.isLoading()).toBeFalse();
        expect(list.rowElements().length).toBe(0);
        expect(list.footerInfo()).toBe('');
        expect(list.loadError()).toMatch(/^The .+ could not be loaded\.$/);
        expect(list.containerText()).not.toContain(config.emptyText);
        expect(list.headerTexts()).toEqual(config.headers);
      });

      it('loads the list again from the Retry button of the load error', () => {
        list.create();
        list.fail(list.expectLoad());

        list.clickRetry();
        const req = list.expectLoad();

        expect(paramsOf(req)).toEqual(FIRST_LOAD);
        list.respond(req);
        expect(list.loadError()).toBeNull();
        expect(list.rowElements().length).toBe(2);
      });

      it('shows the empty state, not a load error, for an empty collection after a failed load', () => {
        list.create();
        list.fail(list.expectLoad());
        list.clickRetry();
        list.respond(list.expectLoad(), page([]));

        expect(list.loadError()).toBeNull();
        expect(list.containerText()).toContain(config.emptyText);
      });

      it('loads again after a failed load', fakeAsync(() => {
        list.create();
        list.fail(list.expectLoad());

        list.typeSearch('retry');
        tick(300);
        list.reload();

        expect(list.rowElements().length).toBe(2);
      }));

      it('clears the rows and the total when a later load fails', () => {
        list.start(manyRows());
        list.clickHeader(config.sort.label);
        list.fail(list.expectLoad());

        expect(list.rowElements().length).toBe(0);
        expect(list.footerInfo()).toBe('');
        expect(list.headerCount()).toBe(config.showsCount ? '0' : null);
        expect(list.loadError()).not.toBeNull();
      });
    });

    if (paginated) {
      describe('pagination', () => {
        it('offers no page buttons when everything fits on one page', () => {
          list.start(page(config.rows, PAGE_SIZE));

          expect(list.root.querySelector('.ui-pagination')).toBeNull();
        });

        it('requests the chosen page with the same page size', () => {
          list.start(manyRows());
          list.clickPage(2);
          const req = list.expectLoad();

          expect(paramsOf(req)).toEqual({ page: '2', itemsPerPage: String(PAGE_SIZE) });

          list.respond(req, manyRows());

          expect(list.footerInfo()).toBe('Showing 31 to 45 from 45 results');
        });
      });
    } else {
      describe('without pagination', () => {
        it('sends no paging parameters and offers no page buttons however many rows there are', () => {
          const req = list.start(manyRows());

          expect(req.request.params.has('page')).toBeFalse();
          expect(req.request.params.has('itemsPerPage')).toBeFalse();
          expect(list.root.querySelector('.ui-pagination')).toBeNull();
        });
      });
    }

    describe('sorting', () => {
      it('sends the order ascending, then descending, then not at all', () => {
        list.start();

        list.clickHeader(config.sort.label);
        let req = list.expectLoad();
        expect(paramsOf(req)).toEqual({ ...FIRST_LOAD, [config.sort.param]: 'asc' });
        list.respond(req);

        list.clickHeader(config.sort.label);
        req = list.expectLoad();
        expect(paramsOf(req)).toEqual({ ...FIRST_LOAD, [config.sort.param]: 'desc' });
        list.respond(req);

        list.clickHeader(config.sort.label);
        req = list.expectLoad();
        expect(paramsOf(req)).toEqual(FIRST_LOAD);
        list.respond(req);
      });

      if (paginated) {
        it('returns to the first page when the order changes', () => {
          list.start(manyRows());
          list.clickPage(2);
          list.reload(manyRows());

          list.clickHeader(config.sort.label);
          const req = list.expectLoad();

          expect(paramsOf(req)).toEqual({ ...FIRST_LOAD, [config.sort.param]: 'asc' });
          list.respond(req, manyRows());
        });
      }

      if (paginated) {
        it('keeps the order when the page changes', () => {
          list.start(manyRows());
          list.clickHeader(config.sort.label);
          list.reload(manyRows());

          list.clickPage(2);
          const req = list.expectLoad();

          expect(paramsOf(req)).toEqual({ page: '2', itemsPerPage: String(PAGE_SIZE), [config.sort.param]: 'asc' });
          list.respond(req, manyRows());
        });
      }

      if (config.unsortableLabel) {
        it(`sends nothing when the ${config.unsortableLabel} header is clicked`, () => {
          list.start();

          list.clickHeader(config.unsortableLabel as string);

          list.expectNoLoad();
          expect(list.isLoading()).toBeFalse();
        });
      }
    });

    describe('search', () => {
      it('waits for the debounce and then sends the search text', fakeAsync(() => {
        list.start();

        list.typeSearch('Aus');
        tick(299);
        list.expectNoLoad();
        tick(1);
        const req = list.expectLoad();

        expect(paramsOf(req)).toEqual({ ...FIRST_LOAD, [config.searchParam]: 'Aus' });
        list.respond(req, page([firstRow]));
        expect(list.rowElements().length).toBe(1);
      }));

      it('sends one request for fast typing', fakeAsync(() => {
        list.start();

        list.typeSearch('A');
        tick(200);
        list.typeSearch('Au');
        tick(300);
        const req = list.expectLoad();

        expect(paramsOf(req)[config.searchParam]).toBe('Au');
        list.respond(req);
      }));

      it('trims the search text', fakeAsync(() => {
        list.start();

        list.typeSearch('  Aus ');
        tick(300);
        const req = list.expectLoad();

        expect(paramsOf(req)[config.searchParam]).toBe('Aus');
        list.respond(req);
      }));

      if (paginated) {
        it('returns to the first page and keeps the order when the search changes', fakeAsync(() => {
          list.start(manyRows());
          list.clickHeader(config.sort.label);
          list.reload(manyRows());
          list.clickPage(2);
          list.reload(manyRows());

          list.typeSearch('Aus');
          tick(300);
          const req = list.expectLoad();

          expect(paramsOf(req)).toEqual({ ...FIRST_LOAD, [config.sort.param]: 'asc', [config.searchParam]: 'Aus' });
          list.respond(req);
        }));
      }

      it('drops the search parameter when the search is cleared', fakeAsync(() => {
        list.start();
        list.typeSearch('Aus');
        tick(300);
        list.reload(page([firstRow]));

        list.typeSearch('');
        tick(300);
        const req = list.expectLoad();

        expect(paramsOf(req)).toEqual(FIRST_LOAD);
        list.respond(req);
      }));
    });

    describe('column visibility', () => {
      const storageKey = `table-columns-${config.columnsKey}`;
      const visibleHeaders = config.headers.filter(label => label !== config.hideable.label);

      it('hides a column and stores the choice', () => {
        list.start();
        list.openColumnSelector();

        list.toggleColumn(config.hideable.label);

        expect(list.headerTexts()).toEqual(visibleHeaders);
        const stored = JSON.parse(localStorage.getItem(storageKey) as string) as Record<string, boolean>;
        expect(stored[config.hideable.key]).toBeFalse();
        expect(Object.values(stored).filter(visible => !visible).length).toBe(1);
        expect(Object.keys(stored).length).toBe(config.headers.length);
      });

      it('restores stored visibility on the next visit', () => {
        localStorage.setItem(storageKey, JSON.stringify({ [config.hideable.key]: false }));

        list.start();

        expect(list.headerTexts()).toEqual(visibleHeaders);
        expect(list.rowTexts(0)).toEqual(
          config.rendered.filter((_, index) => config.headers[index] !== config.hideable.label)
        );
      });

      it('keeps a hidden column hidden after the list is opened again', () => {
        list.start();
        list.openColumnSelector();
        list.toggleColumn(config.hideable.label);
        list.fixture.destroy();

        list.start();

        expect(list.headerTexts()).toEqual(visibleHeaders);
      });

      it('shows a hidden column again when it is switched back on', () => {
        localStorage.setItem(storageKey, JSON.stringify({ [config.hideable.key]: false }));
        list.start();
        list.openColumnSelector();

        list.toggleColumn(config.hideable.label);

        expect(list.headerTexts()).toEqual(config.headers);
        const stored = JSON.parse(localStorage.getItem(storageKey) as string) as Record<string, boolean>;
        expect(stored[config.hideable.key]).toBeTrue();
      });

      it(`does not allow hiding the ${config.lockedLabel} column`, () => {
        list.start();
        list.openColumnSelector();

        expect(list.columnCheckbox(config.lockedLabel)?.disabled).toBeTrue();
        expect(list.columnCheckbox(config.hideable.label)?.disabled).toBeFalse();
      });
    });

    describe('delete', () => {
      it('asks for confirmation, deletes the row and reloads the list', fakeAsync(() => {
        ctx.confirm.and.resolveTo(true);
        list.start();

        list.clickRowAction(0, 'Delete');
        tick();

        expect(ctx.confirm).toHaveBeenCalledOnceWith(config.deleteMessage, 'Delete');
        list.expectDelete(FIRST_ROW_ID).flush(null, NO_CONTENT);
        const req = list.expectLoad();
        expect(paramsOf(req)).toEqual(FIRST_LOAD);
        list.respond(req, page([secondRow]));

        expect(list.rowElements().length).toBe(1);
        expect(list.isRowMenuOpen()).toBeFalse();
      }));

      if (paginated) {
        it('reloads the page the user is on', fakeAsync(() => {
          ctx.confirm.and.resolveTo(true);
          list.start(manyRows());
          list.clickPage(2);
          list.reload(manyRows());

          list.clickRowAction(0, 'Delete');
          tick();
          list.expectDelete(FIRST_ROW_ID).flush(null, NO_CONTENT);
          const req = list.expectLoad();

          expect(paramsOf(req)['page']).toBe('2');
          list.respond(req, page([secondRow], 44));
        }));
      }

      it('sends nothing when the confirmation is cancelled', fakeAsync(() => {
        ctx.confirm.and.resolveTo(false);
        list.start();

        list.clickRowAction(0, 'Delete');
        tick();
        list.fixture.detectChanges();

        expect(ctx.confirm).toHaveBeenCalledTimes(1);
        expect(list.rowElements().length).toBe(2);
        expect(list.isRowMenuOpen()).toBeFalse();
      }));

      it('keeps the rows and does not reload when the delete fails', fakeAsync(() => {
        ctx.confirm.and.resolveTo(true);
        list.start();

        list.clickRowAction(0, 'Delete');
        tick();
        list.expectDelete(FIRST_ROW_ID).flush({ detail: 'In use' }, SERVER_ERROR);
        list.fixture.detectChanges();

        list.expectNoLoad();
        expect(list.rowElements().length).toBe(2);
      }));

      it('shows the reason the API gave when the delete fails', fakeAsync(() => {
        ctx.confirm.and.resolveTo(true);
        list.start();

        list.clickRowAction(0, 'Delete');
        tick();
        list.expectDelete(FIRST_ROW_ID).flush({ detail: 'In use' }, SERVER_ERROR);

        expect(ctx.toastError).toHaveBeenCalledTimes(1);
        expect(ctx.toastError.calls.mostRecent().args[0]).toMatch(/^Failed to delete .+: In use$/);
        expect(ctx.alertError).not.toHaveBeenCalled();
      }));
    });

    if (config.bulkDeleteMessage) {
      describe('bulk delete', () => {
        it('offers the bulk delete button only while rows are selected', () => {
          list.start();
          expect(list.bulkDeleteButton()).toBeNull();

          list.toggleRowSelection(0);
          expect(list.bulkDeleteButton()).not.toBeNull();

          list.toggleRowSelection(0);
          expect(list.bulkDeleteButton()).toBeNull();
        });

        it('deletes every selected row after confirmation and reloads the list', fakeAsync(() => {
          ctx.confirm.and.resolveTo(true);
          list.start();
          list.toggleRowSelection(0);
          list.toggleRowSelection(1);

          list.clickBulkDelete();
          tick();

          expect(ctx.confirm).toHaveBeenCalledOnceWith(config.bulkDeleteMessage as string, 'Delete');
          list.expectDelete(firstRow.id).flush(null, NO_CONTENT);
          list.expectDelete(secondRow.id).flush(null, NO_CONTENT);
          tick();
          const answered = list.answerLiveLoads(page([]));

          expect(answered.length).toBe(1);
          expect(list.rowElements().length).toBe(0);
          expect(list.bulkDeleteButton()).toBeNull();
        }));

        it('deletes only the selected rows', fakeAsync(() => {
          ctx.confirm.and.resolveTo(true);
          list.start();
          list.toggleRowSelection(1);

          list.clickBulkDelete();
          tick();
          list.expectDelete(secondRow.id).flush(null, NO_CONTENT);
          tick();
          const answered = list.answerLiveLoads(page([firstRow]));

          expect(answered.length).toBe(1);
          expect(list.rowElements().length).toBe(1);
        }));

        it('sends nothing when the confirmation is cancelled', fakeAsync(() => {
          ctx.confirm.and.resolveTo(false);
          list.start();
          list.toggleRowSelection(0);

          list.clickBulkDelete();
          tick();
          list.fixture.detectChanges();

          expect(ctx.confirm).toHaveBeenCalledTimes(1);
          expect(list.rowElements().length).toBe(2);
        }));

        it('finishes the other deletes, reloads once and reports the failure when one delete fails', fakeAsync(() => {
          ctx.confirm.and.resolveTo(true);
          list.start();
          list.toggleRowSelection(0);
          list.toggleRowSelection(1);

          list.clickBulkDelete();
          tick();
          list.expectDelete(firstRow.id).flush({ detail: 'In use' }, SERVER_ERROR);
          list.expectNoLoad();
          list.expectDelete(secondRow.id).flush(null, NO_CONTENT);
          tick();
          const answered = list.answerLiveLoads(page([firstRow]));

          expect(answered.length).toBe(1);
          expect(list.rowElements().length).toBe(1);
          expect(ctx.toastError).toHaveBeenCalledTimes(1);
          expect(ctx.toastError.calls.mostRecent().args[0]).toMatch(/^Failed to delete 1 of 2 .+: In use$/);
          expect(list.bulkDeleteButton()).toBeNull();
        }));

        it('shows no error when every delete succeeds', fakeAsync(() => {
          ctx.confirm.and.resolveTo(true);
          list.start();
          list.toggleRowSelection(0);

          list.clickBulkDelete();
          tick();
          list.expectDelete(firstRow.id).flush(null, NO_CONTENT);
          tick();
          list.answerLiveLoads(page([secondRow]));

          expect(ctx.toastError).not.toHaveBeenCalled();
        }));
      });
    }

    if (config.activeToggle) {
      describe('active toggle', () => {
        it('patches isActive and shows the new state without reloading', () => {
          list.start();
          expect(list.rowSwitch(0)?.getAttribute('aria-checked')).toBe('true');

          list.clickRowSwitch(0);
          const req = list.expectPatch(FIRST_ROW_ID);

          expect(req.request.body).toEqual({ isActive: false });
          expect(req.request.headers.get('Content-Type')).toBe('application/merge-patch+json');

          req.flush({ ...firstRow, isActive: false });
          list.fixture.detectChanges();

          list.expectNoLoad();
          expect(list.rowSwitch(0)?.getAttribute('aria-checked')).toBe('false');
          expect(list.rowSwitch(1)?.getAttribute('aria-checked')).toBe('false');
        });

        it('activates an inactive row', () => {
          list.start();

          list.clickRowSwitch(1);
          const req = list.expectPatch(secondRow.id);

          expect(req.request.body).toEqual({ isActive: true });
          req.flush({ ...secondRow, isActive: true });
          list.fixture.detectChanges();
          expect(list.rowSwitch(1)?.getAttribute('aria-checked')).toBe('true');
        });

        it('shows the previous state again when the update fails', () => {
          list.start();

          list.clickRowSwitch(0);
          expect(list.rowSwitch(0)?.getAttribute('aria-checked')).toBe('false');
          list.expectPatch(FIRST_ROW_ID).flush({ detail: 'Server error' }, SERVER_ERROR);
          list.fixture.detectChanges();

          expect(list.rowSwitch(0)?.getAttribute('aria-checked')).toBe('true');
          expect(ctx.toastError).toHaveBeenCalledTimes(1);
          expect(ctx.toastError.calls.mostRecent().args[0]).toMatch(/^Failed to update .+: Server error$/);
          list.expectNoLoad();
        });

        it('can be switched again after a failed update', () => {
          list.start();
          list.clickRowSwitch(0);
          list.expectPatch(FIRST_ROW_ID).flush({ detail: 'Server error' }, SERVER_ERROR);
          list.fixture.detectChanges();

          list.clickRowSwitch(0);
          const retry = list.expectPatch(FIRST_ROW_ID);

          expect(retry.request.body).toEqual({ isActive: false });
          retry.flush({ ...firstRow, isActive: false });
          list.fixture.detectChanges();
          expect(list.rowSwitch(0)?.getAttribute('aria-checked')).toBe('false');
        });
      });
    }

    describe('navigation', () => {
      it('opens the create screen from the add button', () => {
        list.start();
        expect(list.addButton()?.textContent).toContain(config.addLabel);

        list.clickAdd();

        expect(ctx.navigate).toHaveBeenCalledOnceWith([`${config.route}/new`]);
      });

      it('opens the create screen from the mobile footer', () => {
        list.start();

        list.clickMobileAdd();

        expect(ctx.navigate).toHaveBeenCalledOnceWith([`${config.route}/new`]);
      });

      it('opens the edit screen of a row from its actions menu', () => {
        list.start();

        list.clickRowAction(0, 'Edit');

        expect(ctx.navigate).toHaveBeenCalledOnceWith([config.route, FIRST_ROW_ID, 'edit']);
        expect(list.isRowMenuOpen()).toBeFalse();
      });
    });
  });
});

describe('Discounts list specifics', () => {
  const config = configOf('Discounts');
  let ctx: ListContext;
  let list: CrudListHarness;

  beforeEach(() => {
    ctx = setUp(config);
    list = ctx.list;
  });

  afterEach(() => tearDown(ctx));

  it('sorts the Adjustment column by adjustmentPercent', () => {
    list.start();

    list.clickHeader('Adjustment');
    const req = list.expectLoad();

    expect(paramsOf(req)).toEqual({ ...FIRST_PAGE, 'order[adjustmentPercent]': 'asc' });
    list.respond(req);
  });

  it('sorts the Status column by isActive', () => {
    list.start();

    list.clickHeader('Status');
    const req = list.expectLoad();

    expect(paramsOf(req)).toEqual({ ...FIRST_PAGE, 'order[isActive]': 'asc' });
    list.respond(req);
  });

  it('renders an inactive markup with a plus sign and no clients', () => {
    list.start();

    expect(list.rowTexts(1)).toEqual(['8', 'Retail', 'Inactive', '+12.5 %', '0']);
  });

  it('renders a dash when there is no adjustment', () => {
    list.start(page([
      { id: 1, name: 'None', isActive: true, adjustmentPercent: null, clients: [] },
      { id: 2, name: 'Zero', isActive: true, adjustmentPercent: '0.00', clients: [] }
    ]));

    expect(list.rowTexts(0)[3]).toBe('-');
    expect(list.rowTexts(1)[3]).toBe('-');
  });

  it('marks discounts and markups differently', () => {
    list.start();

    const adjustments = list.rowElements().map(row => row.querySelector('.adjustment') as HTMLElement);

    expect(adjustments[0].classList).toContain('adjustment--discount');
    expect(adjustments[1].classList).toContain('adjustment--markup');
  });
});

describe('Fuel surcharges list specifics', () => {
  const config = configOf('Fuel surcharges');
  const deliveryTypesUrl = apiUrl('delivery_types');
  let ctx: ListContext;
  let list: CrudListHarness;

  beforeEach(() => {
    ctx = setUp(config);
    list = ctx.list;
  });

  afterEach(() => tearDown(ctx));

  it('requests the delivery types alongside every load', () => {
    list.create();
    const first = ctx.httpMock.expectOne(r => r.method === 'GET' && r.url === deliveryTypesUrl);
    expect(paramsOf(first)).toEqual({ page: '1', itemsPerPage: '100' });
    first.flush(config.lookup?.body ?? null);
    list.respond(list.expectLoad(), page(config.rows, 45));

    list.clickPage(2);
    const second = ctx.httpMock.expectOne(r => r.method === 'GET' && r.url === deliveryTypesUrl);
    expect(paramsOf(second)).toEqual({ page: '1', itemsPerPage: '100' });
    second.flush(config.lookup?.body ?? null);
    list.respond(list.expectLoad(), page(config.rows, 45));
  });

  it('shows the name of an embedded delivery type', () => {
    list.start();

    expect(list.rowTexts(1)).toEqual(['01.04.2026', '13,0000', 'Pickup']);
  });

  it('shows a dash for an unknown or missing delivery type', () => {
    list.start(page([
      { id: 1, date: '2026-03-01', fuelSurcharge: '1', deliveryType: '/api/v1/delivery_types/999' },
      { id: 2, date: '2026-03-02', fuelSurcharge: '2', deliveryType: null }
    ]));

    expect(list.rowTexts(0)[2]).toBe('-');
    expect(list.rowTexts(1)[2]).toBe('-');
  });
});
