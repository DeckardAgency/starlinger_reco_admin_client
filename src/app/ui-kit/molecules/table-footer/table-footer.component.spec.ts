import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TableFooterComponent } from './table-footer.component';

describe('TableFooterComponent', () => {
  let fixture: ComponentFixture<TableFooterComponent>;
  let host: HTMLElement;
  let pageChange: jasmine.Spy;

  function set(inputs: Record<string, unknown>): void {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  function info(): string {
    return host.querySelector('.table-footer__info')!.textContent!.trim();
  }

  function pages(): number[] {
    return Array.from(host.querySelectorAll('.ui-pagination__page')).map(el => Number(el.textContent!.trim()));
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TableFooterComponent] });
    fixture = TestBed.createComponent(TableFooterComponent);
    host = fixture.nativeElement;
    pageChange = jasmine.createSpy('pageChange');
    fixture.componentInstance.pageChange.subscribe(pageChange);
  });

  it('describes the visible range', () => {
    set({ showingFrom: 11, showingTo: 20, totalItems: 57 });

    expect(info()).toBe('Showing 11 to 20 from 57 results');
  });

  it('shows no range text for an empty list', () => {
    set({ totalItems: 0 });

    expect(info()).toBe('');
  });

  it('shows no pagination unless it is switched on', () => {
    set({ showingFrom: 1, showingTo: 10, totalItems: 57, itemsPerPage: 10 });

    expect(host.querySelector('ui-pagination')).toBeNull();
  });

  it('shows no pagination when everything fits on one page', () => {
    set({ showingFrom: 1, showingTo: 10, totalItems: 10, itemsPerPage: 10, showPagination: true });

    expect(host.querySelector('ui-pagination')).toBeNull();
  });

  it('shows pagination with the right number of pages', () => {
    set({ showingFrom: 1, showingTo: 10, totalItems: 25, itemsPerPage: 10, showPagination: true });

    expect(pages()).toEqual([1, 2, 3]);
  });

  it('passes the current page on', () => {
    set({ totalItems: 25, itemsPerPage: 10, showPagination: true, currentPage: 2 });

    expect(host.querySelector('.ui-pagination__page[aria-current="page"]')!.textContent!.trim()).toBe('2');
  });

  it('emits the page the user selects', () => {
    set({ totalItems: 25, itemsPerPage: 10, showPagination: true, currentPage: 1 });

    host.querySelector<HTMLButtonElement>('.ui-pagination__button--next')!.click();

    expect(pageChange).toHaveBeenCalledOnceWith(2);
  });

  it('shrinks the page list when a filter reduces the total', () => {
    set({ totalItems: 95, itemsPerPage: 10, showPagination: true, currentPage: 1 });

    set({ totalItems: 25 });

    expect(pages()).toEqual([1, 2, 3]);
  });
});
