import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LoggerService } from '@core/services/logger.service';
import { DetailHeaderComponent } from './detail-header.component';

describe('DetailHeaderComponent', () => {
  let fixture: ComponentFixture<DetailHeaderComponent>;
  let host: HTMLElement;
  let back: jasmine.Spy;
  let save: jasmine.Spy;
  let saveAndContinue: jasmine.Spy;
  let discard: jasmine.Spy;

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(DetailHeaderComponent);
    host = fixture.nativeElement;
    const component = fixture.componentInstance;
    back = jasmine.createSpy('back');
    save = jasmine.createSpy('save');
    saveAndContinue = jasmine.createSpy('saveAndContinue');
    discard = jasmine.createSpy('discard');
    component.back.subscribe(back);
    component.save.subscribe(save);
    component.saveAndContinue.subscribe(saveAndContinue);
    component.discard.subscribe(discard);
    set(inputs);
  }

  function set(inputs: Record<string, unknown>): void {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  function title(): string {
    return host.querySelector('.detail-header__title')!.textContent!.trim();
  }

  function actionButton(label: string): HTMLButtonElement | null {
    return Array.from(host.querySelectorAll<HTMLButtonElement>('.detail-header__actions button'))
      .find(b => b.textContent!.trim() === label) ?? null;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DetailHeaderComponent],
      providers: [
        { provide: LoggerService, useValue: jasmine.createSpyObj<LoggerService>('LoggerService', ['debug', 'info', 'warn', 'error']) }
      ]
    });
  });

  describe('title', () => {
    it('uses an explicit title as is', () => {
      create({ title: 'Bearing 6204', entityName: 'product', isEditMode: true });

      expect(title()).toBe('Bearing 6204');
    });

    it('builds a detail title from the entity name in edit mode', () => {
      create({ entityName: 'account', isEditMode: true });

      expect(title()).toBe('Account detail');
    });

    it('builds a new title from the entity name in create mode', () => {
      create({ entityName: 'Account' });

      expect(title()).toBe('New account');
    });

    it('normalises the case of a multi word entity name', () => {
      create({ entityName: 'delivery Type', isEditMode: true });

      expect(title()).toBe('Delivery type detail');
    });

    it('falls back to Edit and New without an entity name', () => {
      create({ isEditMode: true });
      expect(title()).toBe('Edit');

      set({ isEditMode: false });
      expect(title()).toBe('New');
    });
  });

  describe('actions', () => {
    it('emits back', () => {
      create();

      host.querySelector<HTMLButtonElement>('.detail-header__left button')!.click();

      expect(back).toHaveBeenCalledTimes(1);
    });

    it('emits save', () => {
      create();

      actionButton('Save')!.click();

      expect(save).toHaveBeenCalledTimes(1);
      expect(saveAndContinue).not.toHaveBeenCalled();
    });

    it('emits save and continue', () => {
      create();

      actionButton('Save and continue')!.click();

      expect(saveAndContinue).toHaveBeenCalledTimes(1);
      expect(save).not.toHaveBeenCalled();
    });

    it('hides save and continue when switched off', () => {
      create({ showSaveAndContinue: false });

      expect(actionButton('Save and continue')).toBeNull();
      expect(actionButton('Save')).not.toBeNull();
    });

    it('shows discard only when switched on and emits it', () => {
      create();
      expect(actionButton('Discard changes')).toBeNull();

      set({ showDiscard: true });
      actionButton('Discard changes')!.click();

      expect(discard).toHaveBeenCalledTimes(1);
    });

    it('uses custom button labels', () => {
      create({ showDiscard: true, saveLabel: 'Create', saveAndContinueLabel: 'Create and edit', discardLabel: 'Reset' });

      expect(actionButton('Create')).not.toBeNull();
      expect(actionButton('Create and edit')).not.toBeNull();
      expect(actionButton('Reset')).not.toBeNull();
    });

    it('blocks both save buttons while saving', () => {
      create({ isSaving: true });

      expect(actionButton('Save')!.disabled).toBeTrue();
      expect(actionButton('Save')!.classList).toContain('btn--loading');
      expect(actionButton('Save and continue')!.disabled).toBeTrue();

      actionButton('Save')!.click();
      actionButton('Save and continue')!.click();

      expect(save).not.toHaveBeenCalled();
      expect(saveAndContinue).not.toHaveBeenCalled();
    });

    it('blocks both save buttons while saving is disabled by the parent', () => {
      create({ saveDisabled: true });

      expect(actionButton('Save')!.disabled).toBeTrue();
      expect(actionButton('Save')!.classList).not.toContain('btn--loading');
      expect(actionButton('Save and continue')!.disabled).toBeTrue();

      set({ saveDisabled: false });

      expect(actionButton('Save')!.disabled).toBeFalse();
      expect(actionButton('Save and continue')!.disabled).toBeFalse();
    });

    it('enables the save buttons again after saving', () => {
      create({ isSaving: true });

      set({ isSaving: false });

      expect(actionButton('Save')!.disabled).toBeFalse();
      expect(actionButton('Save and continue')!.disabled).toBeFalse();
    });
  });
});
