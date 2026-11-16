import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { SelectComponent } from '@app/ui-kit/atoms/select/select.component';
import {
  AddressFormData,
  AddressModalComponent,
  CountryOption,
  ExistingAddress
} from './address-modal.component';

describe('AddressModalComponent', () => {
  let fixture: ComponentFixture<AddressModalComponent>;
  let host: HTMLElement;
  let saved: AddressFormData[];
  let closed: number;

  const countries: CountryOption[] = [
    { id: 3, name: 'Austria', code: 'AT' },
    { id: 8, name: 'Germany', code: 'DE' }
  ];

  const existingAddress: AddressFormData = {
    id: 5,
    street: 'Sonnenuhrgasse 4',
    city: 'Vienna',
    postalCode: '1060',
    countryId: '3',
    isBilling: false,
    isDelivery: true
  };

  function open(inputs: Record<string, unknown> = {}): void {
    for (const [name, value] of Object.entries({ countries, ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
  }

  function close(): void {
    fixture.componentRef.setInput('isOpen', false);
    fixture.detectChanges();
  }

  function field(name: string): HTMLInputElement {
    return host.querySelector(`input[formControlName="${name}"]`) as HTMLInputElement;
  }

  function type(name: string, value: string): void {
    const input = field(name);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function footerButton(label: string): HTMLButtonElement {
    const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('.modal__footer button'));
    return buttons.find(b => b.textContent?.trim() === label) as HTMLButtonElement;
  }

  function toggle(label: string): HTMLButtonElement {
    const toggles = Array.from(host.querySelectorAll<HTMLElement>('ui-toggle'));
    const match = toggles.find(t => t.textContent?.includes(label)) as HTMLElement;
    return match.querySelector('button[role="switch"]') as HTMLButtonElement;
  }

  function selectCountry(label: string): void {
    (host.querySelector('ui-select [role="combobox"]') as HTMLElement).click();
    fixture.detectChanges();
    const options = Array.from(host.querySelectorAll<HTMLElement>('.ui-select__option'));
    (options.find(o => o.textContent?.trim() === label) as HTMLElement).click();
    fixture.detectChanges();
  }

  function errors(): string[] {
    return Array.from(host.querySelectorAll('.ui-form-field__error')).map(e => e.textContent?.trim() ?? '');
  }

  function clickSave(): void {
    (host.querySelector('.modal__footer .btn--primary') as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AddressModalComponent],
      providers: [provideNoopAnimations()]
    });
    fixture = TestBed.createComponent(AddressModalComponent);
    host = fixture.nativeElement;
    saved = [];
    closed = 0;
    fixture.componentInstance.saveAddress.subscribe(data => saved.push(data));
    fixture.componentInstance.closeModal.subscribe(() => closed++);
    fixture.detectChanges();
  });

  describe('visibility and mode', () => {
    it('renders nothing while closed', () => {
      expect(host.querySelector('.modal')).toBeNull();
    });

    it('opens an empty form in add mode when no address is given', () => {
      open();

      expect(host.querySelector('.modal__title')?.textContent?.trim()).toBe('Add new address');
      expect(footerButton('Add')).toBeTruthy();
      expect(field('street').value).toBe('');
      expect(field('city').value).toBe('');
      expect(field('postalCode').value).toBe('');
      expect(host.querySelector('.ui-select__placeholder-text')?.textContent?.trim()).toBe('Select country');
      expect(toggle('Billing address').getAttribute('aria-checked')).toBe('false');
      expect(toggle('Delivery address').getAttribute('aria-checked')).toBe('false');
    });

    it('opens prefilled in edit mode when the address has an id', () => {
      open({ address: existingAddress });

      expect(host.querySelector('.modal__title')?.textContent?.trim()).toBe('Edit address');
      expect(footerButton('Update')).toBeTruthy();
      expect(field('street').value).toBe('Sonnenuhrgasse 4');
      expect(field('city').value).toBe('Vienna');
      expect(field('postalCode').value).toBe('1060');
      expect(host.querySelector('.ui-select__value')?.textContent?.trim()).toBe('Austria');
      expect(toggle('Billing address').getAttribute('aria-checked')).toBe('false');
      expect(toggle('Delivery address').getAttribute('aria-checked')).toBe('true');
    });

    it('stays in add mode for prefill values without an id', () => {
      open({ address: { street: '', city: '', postalCode: '', countryId: '', isBilling: false, isDelivery: true } });

      expect(host.querySelector('.modal__title')?.textContent?.trim()).toBe('Add new address');
      expect(footerButton('Add')).toBeTruthy();
      expect(toggle('Delivery address').getAttribute('aria-checked')).toBe('true');
      expect(errors()).toEqual([]);
    });
  });

  describe('validation', () => {
    it('blocks saving an empty form and names every required field', () => {
      open();

      clickSave();

      expect(saved).toEqual([]);
      expect(errors()).toEqual(['Street is required', 'City is required', 'Country is required']);
    });

    it('shows no errors before the user touches a field or tries to save', () => {
      open();

      expect(errors()).toEqual([]);
    });

    it('shows the error of a single field once it loses focus', () => {
      open();

      field('street').dispatchEvent(new Event('blur'));
      fixture.detectChanges();

      expect(errors()).toEqual(['Street is required']);
    });

    it('requires at least 3 characters for the street and 2 for the city', () => {
      open();
      type('street', 'ab');
      type('city', 'a');
      selectCountry('Austria');

      clickSave();

      expect(saved).toEqual([]);
      expect(errors()).toEqual([
        'Street must be at least 3 characters',
        'City must be at least 2 characters'
      ]);
    });

    it('requires a country even when street and city are valid', () => {
      open();
      type('street', 'Main Street 1');
      type('city', 'Linz');

      clickSave();

      expect(saved).toEqual([]);
      expect(errors()).toEqual(['Country is required']);
    });

    it('does not require a postal code', () => {
      open();
      type('street', 'Main Street 1');
      type('city', 'Linz');
      selectCountry('Germany');

      clickSave();

      expect(saved.length).toBe(1);
      expect(saved[0].postalCode).toBe('');
    });

    it('clears values and errors from an earlier attempt when it is opened again', async () => {
      open();
      type('street', 'ab');
      clickSave();
      expect(errors().length).toBeGreaterThan(0);

      close();
      // Lets the leave animation remove the previous dialog element.
      await fixture.whenStable();
      expect(host.querySelector('.modal')).toBeNull();
      open();

      expect(field('street').value).toBe('');
      expect(errors()).toEqual([]);
    });
  });

  describe('country', () => {
    it('offers the given countries and shows the chosen one', () => {
      open();

      (host.querySelector('ui-select [role="combobox"]') as HTMLElement).click();
      fixture.detectChanges();
      const labels = Array.from(host.querySelectorAll('.ui-select__option')).map(o => o.textContent?.trim());
      expect(labels).toEqual(['Austria', 'Germany']);

      (host.querySelectorAll<HTMLElement>('.ui-select__option')[1]).click();
      fixture.detectChanges();

      expect(host.querySelector('.ui-select__value')?.textContent?.trim()).toBe('Germany');
    });

    it('emits the country id as a string even when the select reports a number', () => {
      open();
      type('street', 'Main Street 1');
      type('city', 'Linz');

      fixture.debugElement.query(By.directive(SelectComponent)).triggerEventHandler('selectChange', 8);
      fixture.detectChanges();
      clickSave();

      expect(saved[0].countryId).toBe('8');
    });
  });

  describe('saving', () => {
    it('emits the entered values without an id for a new address', () => {
      open();
      type('street', 'Main Street 1');
      type('city', 'Linz');
      type('postalCode', '4020');
      selectCountry('Austria');
      toggle('Delivery address').click();
      fixture.detectChanges();

      clickSave();

      expect(saved).toEqual([{
        street: 'Main Street 1',
        city: 'Linz',
        postalCode: '4020',
        countryId: '3',
        isBilling: false,
        isDelivery: true
      }]);
    });

    it('emits the changed values together with the id of the edited address', () => {
      open({ address: existingAddress });
      type('city', 'Graz');
      toggle('Billing address').click();
      toggle('Delivery address').click();
      fixture.detectChanges();

      clickSave();

      expect(saved).toEqual([{
        id: 5,
        street: 'Sonnenuhrgasse 4',
        city: 'Graz',
        postalCode: '1060',
        countryId: '3',
        isBilling: true,
        isDelivery: false
      }]);
    });

    it('disables the buttons and shows progress while the parent saves', () => {
      open({ address: existingAddress, saving: true });

      const primary = host.querySelector('.modal__footer .btn--primary') as HTMLButtonElement;
      expect(primary.textContent?.trim()).toBe('Saving...');
      expect(primary.disabled).toBeTrue();
      expect(footerButton('Cancel').disabled).toBeTrue();
      expect((host.querySelector('.modal__close') as HTMLButtonElement).disabled).toBeTrue();
    });
  });

  describe('billing warning', () => {
    const others: ExistingAddress[] = [
      { id: 5, street: 'Sonnenuhrgasse 4', city: 'Vienna', isBilling: true, isDelivery: true },
      { id: 6, street: 'Hafenstrasse 2', city: 'Linz', isBilling: false, isDelivery: true }
    ];

    it('warns that the current billing address is replaced when billing is switched on', () => {
      open({ existingAddresses: others });
      expect(host.querySelector('.toggle-warning')).toBeNull();

      toggle('Billing address').click();
      fixture.detectChanges();

      expect(host.querySelector('.toggle-warning')?.textContent?.trim())
        .toBe('"Sonnenuhrgasse 4, Vienna" is currently the billing address and will be overridden.');
    });

    it('does not warn when the edited address is the billing address itself', () => {
      open({ existingAddresses: others, address: { ...existingAddress, isBilling: true } });

      expect(toggle('Billing address').getAttribute('aria-checked')).toBe('true');
      expect(host.querySelector('.toggle-warning')).toBeNull();
    });

    it('does not warn when no other address is used for billing', () => {
      open({ existingAddresses: [others[1]] });

      toggle('Billing address').click();
      fixture.detectChanges();

      expect(host.querySelector('.toggle-warning')).toBeNull();
    });
  });

  describe('closing', () => {
    it('asks to close from Cancel, from the close icon and from the backdrop', () => {
      open();

      footerButton('Cancel').click();
      (host.querySelector('.modal__close') as HTMLButtonElement).click();
      (host.querySelector('.modal-overlay') as HTMLElement).click();

      expect(closed).toBe(3);
      expect(saved).toEqual([]);
    });

    it('does not close when the click lands inside the dialog', () => {
      open();

      (host.querySelector('.modal__body') as HTMLElement).click();

      expect(closed).toBe(0);
    });
  });
});
