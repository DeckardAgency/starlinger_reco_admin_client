import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { LoggerService } from '@core/services/logger.service';
import { RecentSearchItem, SearchComponent, SearchSuggestion } from './search.component';

const SUGGESTIONS: SearchSuggestion[] = [
  { id: 'p1', label: 'Bearing 6204', description: 'Product', type: 'product' },
  { id: 'p2', label: 'Bearing 6205', type: 'product' },
  { id: 'o1', label: 'Order 1001', type: 'order' }
];

const RECENT: RecentSearchItem[] = [
  { query: 'gasket', timestamp: 1 },
  { query: 'seal', timestamp: 2 }
];

describe('SearchComponent', () => {
  const DEBOUNCE = 300;

  let fixture: ComponentFixture<SearchComponent>;
  let host: HTMLElement;
  let search: jasmine.Spy;
  let queryChange: jasmine.Spy;
  let suggestionSelect: jasmine.Spy;
  let recentSearchSelect: jasmine.Spy;
  let clearRecentSearches: jasmine.Spy;

  // Must run inside fakeAsync: the debounce timer and ngModel use the fake clock.
  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(SearchComponent);
    host = fixture.nativeElement;
    const component = fixture.componentInstance;
    search = jasmine.createSpy('search');
    queryChange = jasmine.createSpy('queryChange');
    suggestionSelect = jasmine.createSpy('suggestionSelect');
    recentSearchSelect = jasmine.createSpy('recentSearchSelect');
    clearRecentSearches = jasmine.createSpy('clearRecentSearches');
    component.search.subscribe(search);
    component.queryChange.subscribe(queryChange);
    component.suggestionSelect.subscribe(suggestionSelect);
    component.recentSearchSelect.subscribe(recentSearchSelect);
    component.clearRecentSearches.subscribe(clearRecentSearches);
    set(inputs);
    tick();
    fixture.detectChanges();
  }

  function set(inputs: Record<string, unknown>): void {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  function input(): HTMLInputElement {
    return host.querySelector<HTMLInputElement>('.ui-search__input')!;
  }

  function type(text: string): void {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function press(key: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    input().dispatchEvent(event);
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    return event;
  }

  function focus(): void {
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
  }

  function itemLabels(): string[] {
    return Array.from(host.querySelectorAll('.ui-search__item-label')).map(el => el.textContent!.trim());
  }

  function activeLabel(): string | null {
    return host.querySelector('.ui-search__item--active .ui-search__item-label')?.textContent!.trim() ?? null;
  }

  function dropdownOpen(): boolean {
    return host.querySelector('.ui-search__dropdown') !== null;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SearchComponent],
      providers: [
        { provide: LoggerService, useValue: jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']) }
      ]
    });
  });

  describe('typing', () => {
    it('reports every change at once and searches after the debounce time', fakeAsync(() => {
      create();

      type('bea');

      expect(queryChange).toHaveBeenCalledOnceWith('bea');
      expect(search).not.toHaveBeenCalled();

      tick(DEBOUNCE - 1);
      expect(search).not.toHaveBeenCalled();

      tick(1);
      expect(search).toHaveBeenCalledOnceWith('bea');
    }));

    it('searches once for a burst of keystrokes', fakeAsync(() => {
      create();

      type('b');
      tick(100);
      type('be');
      tick(100);
      type('bea');
      tick(DEBOUNCE);

      expect(queryChange.calls.allArgs()).toEqual([['b'], ['be'], ['bea']]);
      expect(search).toHaveBeenCalledOnceWith('bea');
    }));

    it('does not search below the minimum length', fakeAsync(() => {
      create();

      type('b');
      tick(DEBOUNCE);

      expect(search).not.toHaveBeenCalled();
      expect(queryChange).toHaveBeenCalledOnceWith('b');
    }));

    it('honours a custom minimum length and debounce time', fakeAsync(() => {
      create({ minLength: 4, debounceMs: 1000 });

      type('bea');
      tick(1000);
      expect(search).not.toHaveBeenCalled();

      type('bear');
      tick(999);
      expect(search).not.toHaveBeenCalled();

      tick(1);
      expect(search).toHaveBeenCalledOnceWith('bear');
    }));

    it('does not repeat a search for an unchanged query', fakeAsync(() => {
      create();

      type('bea');
      tick(DEBOUNCE);
      type('bear');
      type('bea');
      tick(DEBOUNCE);

      expect(search).toHaveBeenCalledOnceWith('bea');
    }));

    it('searches again when the same query is typed after clearing the field', fakeAsync(() => {
      pending('Clearing the field does not reset the duplicate filter, so the repeated query is swallowed');
      create();
      type('bea');
      tick(DEBOUNCE);
      host.querySelector<HTMLButtonElement>('.ui-search__clear')!.click();
      fixture.detectChanges();
      tick(DEBOUNCE);

      type('bea');
      tick(DEBOUNCE);

      expect(search.calls.allArgs()).toEqual([['bea'], ['bea']]);
    }));

    it('searches at once on Enter', fakeAsync(() => {
      create();
      type('bea');

      const event = press('Enter');

      expect(search).toHaveBeenCalledWith('bea');
      expect(event.defaultPrevented).toBeTrue();
      tick(DEBOUNCE);
    }));

    it('does not search on Enter below the minimum length', fakeAsync(() => {
      create();
      type('b');

      press('Enter');
      tick(DEBOUNCE);

      expect(search).not.toHaveBeenCalled();
    }));
  });

  describe('suggestions', () => {
    it('lists suggestions once the query is long enough', fakeAsync(() => {
      create({ suggestions: SUGGESTIONS });

      type('b');
      expect(dropdownOpen()).toBeFalse();

      type('be');
      expect(itemLabels()).toEqual(['Bearing 6204', 'Bearing 6205', 'Order 1001']);
      expect(host.querySelector('.ui-search__item-description')!.textContent!.trim()).toBe('Product');
      tick(DEBOUNCE);
    }));

    it('limits the list to the maximum number of suggestions', fakeAsync(() => {
      create({ suggestions: SUGGESTIONS, maxSuggestions: 2 });

      type('be');

      expect(itemLabels()).toEqual(['Bearing 6204', 'Bearing 6205']);
      tick(DEBOUNCE);
    }));

    it('shows the empty message when nothing matches', fakeAsync(() => {
      create({ emptyMessage: 'Nothing found' });

      type('zzz');

      expect(itemLabels()).toEqual([]);
      expect(host.querySelector('.ui-search__empty-text')!.textContent!.trim()).toBe('Nothing found');
      tick(DEBOUNCE);
    }));

    it('shows a spinner and no list while loading', fakeAsync(() => {
      create({ suggestions: SUGGESTIONS, loading: true });

      type('be');

      expect(host.querySelector('ui-spinner')).not.toBeNull();
      expect(dropdownOpen()).toBeFalse();
      tick(DEBOUNCE);
    }));

    it('selects the clicked suggestion, fills the field and closes the list', fakeAsync(() => {
      create({ suggestions: SUGGESTIONS });
      type('be');

      host.querySelectorAll<HTMLElement>('.ui-search__item')[1].click();
      fixture.detectChanges();
      tick();
      fixture.detectChanges();

      expect(suggestionSelect).toHaveBeenCalledOnceWith(SUGGESTIONS[1]);
      expect(input().value).toBe('Bearing 6205');
      expect(dropdownOpen()).toBeFalse();
      tick(DEBOUNCE);
    }));

    it('moves through the suggestions with the arrow keys and stops at the ends', fakeAsync(() => {
      create({ suggestions: SUGGESTIONS });
      type('be');
      expect(activeLabel()).toBeNull();

      press('ArrowDown');
      expect(activeLabel()).toBe('Bearing 6204');

      press('ArrowDown');
      press('ArrowDown');
      press('ArrowDown');
      expect(activeLabel()).toBe('Order 1001');

      press('ArrowUp');
      expect(activeLabel()).toBe('Bearing 6205');

      press('ArrowUp');
      press('ArrowUp');
      press('ArrowUp');
      expect(activeLabel()).toBeNull();
      tick(DEBOUNCE);
    }));

    it('selects the highlighted suggestion on Enter instead of searching for the text', fakeAsync(() => {
      create({ suggestions: SUGGESTIONS });
      type('be');
      tick(DEBOUNCE);
      search.calls.reset();
      press('ArrowDown');
      press('ArrowDown');

      press('Enter');

      expect(suggestionSelect).toHaveBeenCalledOnceWith(SUGGESTIONS[1]);
      expect(search).not.toHaveBeenCalled();
      expect(input().value).toBe('Bearing 6205');
      expect(dropdownOpen()).toBeFalse();
    }));

    it('closes the list on Escape', fakeAsync(() => {
      create({ suggestions: SUGGESTIONS });
      type('be');

      press('Escape');

      expect(dropdownOpen()).toBeFalse();
      tick(DEBOUNCE);
    }));

    it('closes the list when the user clicks elsewhere', fakeAsync(() => {
      create({ suggestions: SUGGESTIONS });
      type('be');

      document.body.click();
      fixture.detectChanges();

      expect(dropdownOpen()).toBeFalse();
      tick(DEBOUNCE);
    }));

    it('keeps the list open when the user clicks inside the search box', fakeAsync(() => {
      create({ suggestions: SUGGESTIONS });
      type('be');

      host.querySelector<HTMLElement>('.ui-search__input-wrapper')!.click();
      fixture.detectChanges();

      expect(dropdownOpen()).toBeTrue();
      tick(DEBOUNCE);
    }));

    it('reopens the list on focus when the query still has suggestions', fakeAsync(() => {
      create({ suggestions: SUGGESTIONS });
      type('be');
      document.body.click();
      fixture.detectChanges();

      focus();

      expect(dropdownOpen()).toBeTrue();
      tick(DEBOUNCE);
    }));
  });

  describe('recent searches', () => {
    it('lists recent searches when the empty field gets focus', fakeAsync(() => {
      create({ recentSearches: RECENT });
      expect(dropdownOpen()).toBeFalse();

      focus();

      expect(host.querySelector('.ui-search__dropdown-title')!.textContent!.trim()).toBe('Recent Searches');
      expect(itemLabels()).toEqual(['gasket', 'seal']);
    }));

    it('lists nothing when recent searches are switched off', fakeAsync(() => {
      create({ recentSearches: RECENT, showRecentSearches: false });

      focus();

      expect(dropdownOpen()).toBeFalse();
    }));

    it('replaces recent searches with suggestions while typing and shows them again when emptied', fakeAsync(() => {
      create({ recentSearches: RECENT, suggestions: SUGGESTIONS });
      focus();

      type('be');
      expect(itemLabels()).toEqual(['Bearing 6204', 'Bearing 6205', 'Order 1001']);

      type('');
      expect(itemLabels()).toEqual(['gasket', 'seal']);
      tick(DEBOUNCE);
    }));

    it('runs a clicked recent search', fakeAsync(() => {
      create({ recentSearches: RECENT });
      focus();

      host.querySelectorAll<HTMLElement>('.ui-search__item')[1].click();
      fixture.detectChanges();
      tick(DEBOUNCE);
      fixture.detectChanges();

      expect(recentSearchSelect).toHaveBeenCalledOnceWith(RECENT[1]);
      expect(input().value).toBe('seal');
      expect(search).toHaveBeenCalledOnceWith('seal');
      expect(host.querySelector('.ui-search__dropdown-title')).toBeNull();
    }));

    it('runs the highlighted recent search on Enter', fakeAsync(() => {
      create({ recentSearches: RECENT });
      focus();
      press('ArrowDown');

      press('Enter');
      tick(DEBOUNCE);

      expect(recentSearchSelect).toHaveBeenCalledOnceWith(RECENT[0]);
      expect(search).toHaveBeenCalledOnceWith('gasket');
    }));

    it('asks the parent to clear recent searches and hides the list', fakeAsync(() => {
      create({ recentSearches: RECENT });
      focus();

      host.querySelector<HTMLButtonElement>('.ui-search__dropdown-clear')!.click();
      fixture.detectChanges();

      expect(clearRecentSearches).toHaveBeenCalledTimes(1);
      expect(dropdownOpen()).toBeFalse();
    }));
  });

  describe('clear button and shortcut hint', () => {
    it('shows the shortcut hint while empty and the clear button once there is text', fakeAsync(() => {
      create();
      expect(host.querySelector('.ui-search__clear')).toBeNull();
      expect(host.querySelector('.ui-search__shortcut')!.textContent).toContain('K');

      type('bea');

      expect(host.querySelector('.ui-search__clear')).not.toBeNull();
      expect(host.querySelector('.ui-search__shortcut')).toBeNull();
      tick(DEBOUNCE);
    }));

    it('empties the field, reports the empty query, closes the list and keeps focus', fakeAsync(() => {
      create({ suggestions: SUGGESTIONS });
      type('bea');
      tick(DEBOUNCE);
      queryChange.calls.reset();
      const focusSpy = spyOn(input(), 'focus');

      host.querySelector<HTMLButtonElement>('.ui-search__clear')!.click();
      fixture.detectChanges();
      tick();
      fixture.detectChanges();

      expect(input().value).toBe('');
      expect(queryChange).toHaveBeenCalledOnceWith('');
      expect(dropdownOpen()).toBeFalse();
      expect(focusSpy).toHaveBeenCalled();
    }));

    it('hides the clear button and the hint when configured', fakeAsync(() => {
      create({ showClear: false, showShortcut: false });
      expect(host.querySelector('.ui-search__shortcut')).toBeNull();

      type('bea');

      expect(host.querySelector('.ui-search__clear')).toBeNull();
      tick(DEBOUNCE);
    }));
  });

  describe('keyboard shortcut', () => {
    function shortcut(init: KeyboardEventInit): KeyboardEvent {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      document.dispatchEvent(event);
      return event;
    }

    it('focuses the field on Ctrl+K', fakeAsync(() => {
      create();
      const focusSpy = spyOn(input(), 'focus');

      const event = shortcut({ key: 'k', ctrlKey: true });

      expect(focusSpy).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBeTrue();
    }));

    it('focuses the field on Cmd+K', fakeAsync(() => {
      create();
      const focusSpy = spyOn(input(), 'focus');

      shortcut({ key: 'k', metaKey: true });

      expect(focusSpy).toHaveBeenCalledTimes(1);
    }));

    it('ignores the key without a modifier and other shortcuts', fakeAsync(() => {
      create();
      const focusSpy = spyOn(input(), 'focus');

      const plain = shortcut({ key: 'k' });
      const other = shortcut({ key: 's', ctrlKey: true });

      expect(focusSpy).not.toHaveBeenCalled();
      expect(plain.defaultPrevented).toBeFalse();
      expect(other.defaultPrevented).toBeFalse();
    }));

    it('uses a custom shortcut key', fakeAsync(() => {
      create({ shortcutKey: 'F' });
      const focusSpy = spyOn(input(), 'focus');

      shortcut({ key: 'k', ctrlKey: true });
      expect(focusSpy).not.toHaveBeenCalled();

      shortcut({ key: 'f', ctrlKey: true });
      expect(focusSpy).toHaveBeenCalledTimes(1);
    }));
  });

  it('disables the field when disabled', fakeAsync(() => {
    create({ disabled: true });

    expect(input().disabled).toBeTrue();
    expect(host.querySelector('.ui-search')!.classList).toContain('ui-search--disabled');
  }));
});
