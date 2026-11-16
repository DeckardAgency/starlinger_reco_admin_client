import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PaginationComponent } from './pagination.component';

describe('PaginationComponent', () => {
  let fixture: ComponentFixture<PaginationComponent>;
  let host: HTMLElement;
  let pageChange: jasmine.Spy;

  function create(inputs: Record<string, unknown>): void {
    fixture = TestBed.createComponent(PaginationComponent);
    host = fixture.nativeElement;
    pageChange = jasmine.createSpy('pageChange');
    fixture.componentInstance.pageChange.subscribe(pageChange);
    set(inputs);
  }

  function set(inputs: Record<string, unknown>): void {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  function pages(): number[] {
    return Array.from(host.querySelectorAll('.ui-pagination__page')).map(el => Number(el.textContent!.trim()));
  }

  function activePage(): number | null {
    const active = host.querySelector('.ui-pagination__page[aria-current="page"]');
    return active ? Number(active.textContent!.trim()) : null;
  }

  function button(kind: 'first' | 'prev' | 'next' | 'last'): HTMLButtonElement {
    return host.querySelector<HTMLButtonElement>(`.ui-pagination__button--${kind}`)!;
  }

  function clickPage(page: number): void {
    const element = Array.from(host.querySelectorAll<HTMLButtonElement>('.ui-pagination__page'))
      .find(el => Number(el.textContent!.trim()) === page);
    if (!element) {
      throw new Error(`Page ${page} is not visible`);
    }
    element.click();
    fixture.detectChanges();
  }

  function ellipsisCount(): number {
    return host.querySelectorAll('.ui-pagination__ellipsis').length;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [PaginationComponent] });
  });

  describe('visibility', () => {
    it('renders nothing without items', () => {
      create({ totalItems: 0 });

      expect(host.querySelector('nav')).toBeNull();
    });

    it('renders nothing when all items fit on one page', () => {
      create({ totalItems: 10, itemsPerPage: 10 });

      expect(host.querySelector('nav')).toBeNull();
    });

    it('renders as soon as there is a second page', () => {
      create({ totalItems: 11, itemsPerPage: 10 });

      expect(pages()).toEqual([1, 2]);
    });
  });

  describe('page maths', () => {
    it('rounds a partly filled last page up', () => {
      create({ totalItems: 41, itemsPerPage: 10 });

      expect(pages()).toEqual([1, 2, 3, 4, 5]);
      expect(ellipsisCount()).toBe(0);
    });

    it('uses the page size', () => {
      create({ totalItems: 60, itemsPerPage: 20 });

      expect(pages()).toEqual([1, 2, 3]);
    });

    it('shows the first window with a trailing gap on the first page', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 1 });

      expect(pages()).toEqual([1, 2, 3, 4, 5]);
      expect(ellipsisCount()).toBe(1);
      expect(activePage()).toBe(1);
    });

    it('centres the window around a middle page with gaps on both sides', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 6 });

      expect(pages()).toEqual([4, 5, 6, 7, 8]);
      expect(ellipsisCount()).toBe(2);
      expect(activePage()).toBe(6);
    });

    it('shows the last window with a leading gap on the last page', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 10 });

      expect(pages()).toEqual([6, 7, 8, 9, 10]);
      expect(ellipsisCount()).toBe(1);
      expect(activePage()).toBe(10);
    });

    it('keeps the window inside the range near the end', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 9 });

      expect(pages()).toEqual([6, 7, 8, 9, 10]);
    });

    it('honours a smaller window', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 5, maxVisiblePages: 3 });

      expect(pages()).toEqual([4, 5, 6]);
    });

    it('follows the current page set by the parent', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 1 });

      set({ currentPage: 7 });

      expect(activePage()).toBe(7);
      expect(pages()).toEqual([5, 6, 7, 8, 9]);
    });

    it('recalculates the pages when the total changes', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 1 });

      set({ totalItems: 25 });

      expect(pages()).toEqual([1, 2, 3]);
      expect(ellipsisCount()).toBe(0);
    });

    it('recalculates the pages when the page size changes', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 1 });

      set({ itemsPerPage: 50 });

      expect(pages()).toEqual([1, 2]);
    });

    it('disappears when a changed total fits on one page', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 1 });

      set({ totalItems: 4 });

      expect(host.querySelector('nav')).toBeNull();
    });
  });

  describe('boundaries', () => {
    it('disables first and previous on the first page', () => {
      create({ totalItems: 30, itemsPerPage: 10, currentPage: 1 });

      expect(button('first').disabled).toBeTrue();
      expect(button('prev').disabled).toBeTrue();
      expect(button('next').disabled).toBeFalse();
      expect(button('last').disabled).toBeFalse();
    });

    it('disables next and last on the last page', () => {
      create({ totalItems: 30, itemsPerPage: 10, currentPage: 3 });

      expect(button('first').disabled).toBeFalse();
      expect(button('prev').disabled).toBeFalse();
      expect(button('next').disabled).toBeTrue();
      expect(button('last').disabled).toBeTrue();
    });

    it('enables all buttons on a middle page', () => {
      create({ totalItems: 30, itemsPerPage: 10, currentPage: 2 });

      expect([button('first'), button('prev'), button('next'), button('last')].map(b => b.disabled))
        .toEqual([false, false, false, false]);
    });

    it('does not emit for pages outside the range', () => {
      create({ totalItems: 30, itemsPerPage: 10, currentPage: 3 });

      fixture.componentInstance.goToNext();
      fixture.componentInstance.goToPage(0);
      fixture.componentInstance.goToPage(4);

      expect(pageChange).not.toHaveBeenCalled();
      expect(fixture.componentInstance.currentPage).toBe(3);
    });

    it('hides the first and last buttons when configured', () => {
      create({ totalItems: 30, itemsPerPage: 10, showFirstLast: false });

      expect(button('first')).toBeNull();
      expect(button('last')).toBeNull();
      expect(button('prev')).not.toBeNull();
      expect(button('next')).not.toBeNull();
    });
  });

  describe('events', () => {
    it('emits the clicked page and marks it active', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 1 });

      clickPage(3);

      expect(pageChange).toHaveBeenCalledOnceWith(3);
      expect(activePage()).toBe(3);
    });

    it('does not emit when the current page is clicked', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 2 });

      clickPage(2);

      expect(pageChange).not.toHaveBeenCalled();
    });

    it('emits the next page', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 4 });

      button('next').click();

      expect(pageChange).toHaveBeenCalledOnceWith(5);
    });

    it('emits the previous page', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 4 });

      button('prev').click();

      expect(pageChange).toHaveBeenCalledOnceWith(3);
    });

    it('emits the first page', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 4 });

      button('first').click();

      expect(pageChange).toHaveBeenCalledOnceWith(1);
    });

    it('emits the last page', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 4 });

      button('last').click();

      expect(pageChange).toHaveBeenCalledOnceWith(10);
    });

    it('moves the window along while the user pages forward', () => {
      create({ totalItems: 95, itemsPerPage: 10, currentPage: 1 });

      for (let i = 0; i < 4; i++) {
        button('next').click();
        fixture.detectChanges();
      }

      expect(pageChange.calls.allArgs()).toEqual([[2], [3], [4], [5]]);
      expect(pages()).toEqual([3, 4, 5, 6, 7]);
      expect(activePage()).toBe(5);
    });
  });
});
