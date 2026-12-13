import { Component, ChangeDetectionStrategy, ChangeDetectorRef, signal, computed, OnInit, OnDestroy, inject, ViewChild, TemplateRef, AfterViewInit } from '@angular/core';

import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, Subject, catchError, combineLatest, takeUntil, finalize, debounceTime, switchMap, tap } from 'rxjs';

import { ToggleComponent } from '@app/ui-kit/atoms/toggle/toggle.component';
import { TabsComponent, TabItem } from '@app/ui-kit/molecules/tabs/tabs.component';
import { BadgeComponent, BadgeVariant } from '@app/ui-kit/atoms/badge/badge.component';
import { IconComponent } from '@app/ui-kit/atoms/icon/icon.component';
import { AvatarComponent } from '@app/ui-kit/atoms/avatar/avatar.component';
import { FormFieldComponent } from '@app/ui-kit/molecules/form-field/form-field.component';
import { BreadcrumbsComponent } from '@app/ui-kit/molecules/breadcrumbs/breadcrumbs.component';
import { DetailHeaderComponent } from '@app/ui-kit/molecules/detail-header/detail-header.component';
import { TableFooterComponent } from '@app/ui-kit/molecules/table-footer/table-footer.component';
import { TableActionsDropdownComponent, TableAction, ActionClickEvent } from '@app/ui-kit/molecules/table-actions-dropdown/table-actions-dropdown.component';
import { DataTableComponent, TableColumn } from '@app/ui-kit/organisms/data-table/data-table.component';
import { MobileFooterComponent } from '@app/ui-kit/molecules/mobile-footer/mobile-footer.component';
import { ToastService } from '@app/ui-kit/organisms/toast-container/toast-container.component';
import { ModalComponent } from '@app/ui-kit/organisms/modal/modal.component';
import { AddressModalComponent, AddressFormData } from '../../../shared/components/modals/address-modal/address-modal.component';
import { Account, AccountKind } from '@core/models/account.model';
import { ClientService } from '@core/services/http/client.service';
import { OrderService } from '@core/services/http/order.service';
import { AddressService } from '@core/services/http/address.service';
import { UserService } from '@core/services/http/user.service';
import { ClientDetail, ClientAddress } from '@core/models/client.model';
import { Order } from '@core/models/order.model';
import { CountryService } from '@core/services/http/country.service';
import { LoggerService } from '@core/services/logger.service';
import { formatMoney } from '@shared/utils/money.utils';
import { emailListError, parseEmailList } from '@shared/utils/email-list.utils';
import { loadFailureMessage } from '@shared/utils/api-error.utils';
import { LoadErrorComponent } from '@app/ui-kit/molecules/load-error/load-error.component';
import { CountryOption } from '../../../shared/components/modals/address-modal/address-modal.component';

// Interfaces for tab data
interface Address {
  id: number;
  street: string;
  city: string;
  postalCode: string;
  countryId: string;
  country: string;
  isBilling: boolean;
  isDelivery: boolean;
  isActive: boolean;
}

interface ShopOrder {
  orderId: number;
  type: 'order' | 'manual';
  dateCreated: string;
  internalRef: string;
  customer: {
    name: string;
    initials: string;
    avatar?: string;
  };
  partsOrdered: number;
  amount: string;
  status: string;
  statusLabel: string;
  statusVariant: BadgeVariant;
}

/** Row of the "Managed clients" tab and of the add-client picker. */
interface ManagedClientRow {
  id: number;
  name: string;
  code: string;
}

// Default empty account for new mode
/** At most this many addresses per list (CC, BCC), as the API (Client::MAX_ORDER_CONFIRMATION_COPIES). */
const MAX_ORDER_CONFIRMATION_COPIES = 10;

const EMPTY_ACCOUNT: Account = {
  id: 0,
  code: '',
  vatNumber: '',
  name: '',
  email: '',
  status: 'active',
  vatExempt: false,
  purchaseLimit: 0,
  amountSpent: 0,
  isActive: true,
  phone: '',
  otherPhone: '',
  otherEmail: '',
  fax: '',
  web: ''
};

@Component({
  selector: 'app-accounts-edit',
  standalone: true,
  imports: [
    ToggleComponent,
    TabsComponent,
    BadgeComponent,
    IconComponent,
    AvatarComponent,
    FormFieldComponent,
    BreadcrumbsComponent,
    DetailHeaderComponent,
    TableFooterComponent,
    TableActionsDropdownComponent,
    DataTableComponent,
    MobileFooterComponent,
    LoadErrorComponent,
    ModalComponent,
    AddressModalComponent
],
  templateUrl: './accounts-edit.component.html',
  styleUrls: ['./accounts-edit.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AccountsEditComponent implements OnInit, OnDestroy, AfterViewInit {
  private cdr = inject(ChangeDetectorRef);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private clientService = inject(ClientService);
  private userService = inject(UserService);
  private orderService = inject(OrderService);
  private addressService = inject(AddressService);
  private countryService = inject(CountryService);
  private toastService = inject(ToastService);
  private logger = inject(LoggerService);
  private destroy$ = new Subject<void>();

  isLoading = signal(false);
  isSaving = signal(false);
  loadError = signal<string | null>(null);

  // Template refs for custom cell rendering
  @ViewChild('userRoleTemplate') userRoleTemplate!: TemplateRef<any>;
  @ViewChild('userStatusTemplate') userStatusTemplate!: TemplateRef<any>;
  @ViewChild('userActionsTemplate') userActionsTemplate!: TemplateRef<any>;
  @ViewChild('addressBillingTemplate') addressBillingTemplate!: TemplateRef<any>;
  @ViewChild('addressDeliveryTemplate') addressDeliveryTemplate!: TemplateRef<any>;
  @ViewChild('addressActionsTemplate') addressActionsTemplate!: TemplateRef<any>;
  @ViewChild('orderTypeTemplate') orderTypeTemplate!: TemplateRef<any>;
  @ViewChild('orderCustomerTemplate') orderCustomerTemplate!: TemplateRef<any>;
  @ViewChild('orderStatusTemplate') orderStatusTemplate!: TemplateRef<any>;
  @ViewChild('orderActionsTemplate') orderActionsTemplate!: TemplateRef<any>;
  @ViewChild('managedClientActionsTemplate') managedClientActionsTemplate!: TemplateRef<any>;
  // Table column configs
  usersColumns: TableColumn[] = [];
  addressesColumns: TableColumn[] = [];
  shopOrdersColumns: TableColumn[] = [];
  manualEntriesColumns: TableColumn[] = [];
  managedClientsColumns: TableColumn[] = [];

  // Mode tracking
  isEditMode = signal(false);
  accountId = signal<string | null>(null);

  /**
   * Customer or agent. For a NEW company it comes from the route (`data.kind`:
   * which section you add from) and locks the Agent toggle; for an existing one
   * it is derived from the loaded `isClientAgent`, so legacy /admin/clients/:id
   * links still land on the right kind. Updated on save (the toggle stays
   * editable in edit mode), so Back / Save return to the list of the saved kind.
   */
  kind = signal<AccountKind>('customer');
  /** 'Customers' / 'Agents', used in the breadcrumb */
  kindLabel = computed(() => this.kind() === 'agent' ? 'Agents' : 'Customers');
  listUrl = computed(() => this.kind() === 'agent' ? '/admin/agents/list' : '/admin/customers/list');
  pageTitle = computed(() => {
    const noun = this.kind() === 'agent' ? 'agent' : 'customer';
    return this.isEditMode() ? noun.charAt(0).toUpperCase() + noun.slice(1) : `Add ${noun}`;
  });

  // Where Back / "Save and continue" land when this page was opened from another
  // admin page (e.g. an agent's "Managed clients" tab). Only in-app targets.
  private returnTo = signal<string | null>(null);

  // Account data - starts empty
  account = signal<Account>({ ...EMPTY_ACCOUNT });

  // Users data - starts empty, loaded in edit mode
  clientUsers = signal<{ id: number; fullName: string; email: string; role: string; isActive: boolean }[]>([]);

  // Addresses data - starts empty, loaded in edit mode
  addresses = signal<Address[]>([]);
  /** False until the client's addresses were fetched, so the warning never flashes while loading. */
  addressesLoaded = signal(false);
  /** The address request failed: the tab shows an error state instead of an empty table. */
  addressesLoadFailed = signal(false);
  ordersLoadFailed = signal(false);
  /**
   * Mirrors the server's Client.hasActiveDeliveryAddress, but derived from the loaded
   * list so it clears the moment an address is added here. Users of such a client
   * cannot place orders (checkout needs a shipping address).
   */
  missingDeliveryAddress = computed(() =>
    this.isEditMode() && this.kind() === 'customer' && this.addressesLoaded() && !this.addresses().some(a => a.isActive && a.isDelivery)
  );

  // Shop orders data - starts empty, loaded in edit mode (server-side paginated)
  shopOrders = signal<ShopOrder[]>([]);
  ordersPage = signal(1);
  readonly ordersItemsPerPage = 30;
  ordersTotalItems = signal(0);
  ordersShowingFrom = computed(() => this.ordersTotalItems() === 0 ? 0 : (this.ordersPage() - 1) * this.ordersItemsPerPage + 1);
  ordersShowingTo = computed(() => Math.min(this.ordersPage() * this.ordersItemsPerPage, this.ordersTotalItems()));
  private ordersClientId: number | null = null;

  // Manual entries data - starts empty, loaded in edit mode
  manualEntries = signal<ShopOrder[]>([]);

  // Tabs configuration ("Customers" only shows for agents)
  tabs = computed<TabItem[]>(() => {
    const base: TabItem[] = [
      { id: 'users', label: 'Users' },
      { id: 'addresses', label: 'Addresses' },
      { id: 'shop-orders', label: 'Shop orders' }
    ];
    if (this.isClientAgent()) {
      base.push({ id: 'managed-clients', label: 'Customers' });
    }
    return base;
  });

  activeTab = signal('users');

  // Dropdown state
  openDropdownId = signal<number | string | null>(null);

  // Form state
  isActive = signal(true);
  isClientAgent = signal(false);

  /**
   * Copies of every order confirmation of this company, as typed (comma-separated):
   * CC, and BCC that the customer does not see. Admin-only fields of the API.
   */
  orderConfirmationCcText = signal('');
  orderConfirmationBccText = signal('');
  orderConfirmationCc = computed(() => parseEmailList(this.orderConfirmationCcText()));
  orderConfirmationBcc = computed(() => parseEmailList(this.orderConfirmationBccText()));

  // Unsaved-change detection: serialized form state as last loaded/saved vs. now.
  private savedSnapshot = signal('');
  isDirty = computed(() =>
    this.serializeForm(this.account(), this.isActive(), this.isClientAgent()) !== this.savedSnapshot()
  );

  // Managed clients (client-agent only)
  managedClients = signal<ManagedClientRow[]>([]);
  /** Last list confirmed by the server; restored when an update fails. */
  private savedManagedClients: ManagedClientRow[] = [];
  private managedClientsRequest = 0;
  isManagedClientModalOpen = signal(false);
  /** Latest server-side search results for the "Add managed clients" picker. */
  availableClients = signal<ManagedClientRow[]>([]);
  /** Picker candidates: search results minus this client and the already-managed ones. */
  filteredAvailableClients = computed(() => {
    const selfId = this.account().id;
    const managedIds = new Set(this.managedClients().map(c => c.id));
    return this.availableClients().filter(c => c.id !== selfId && !managedIds.has(c.id));
  });
  managedClientSearchQuery = signal('');
  isLoadingAvailableClients = signal(false);
  private managedClientSearch$ = new Subject<string>();

  // Address modal state
  isAddressModalOpen = signal(false);
  /** Address being edited, or id-less prefill values for a new one (modal stays in "Add" mode). */
  selectedAddress = signal<AddressFormData | null>(null);
  isAddressSaving = signal(false);
  countries = signal<CountryOption[]>([]);

  // User assignment modal state
  isUserModalOpen = signal(false);
  unassignedUsers = signal<{ id: number; fullName: string; email: string; role: string }[]>([]);
  filteredUnassignedUsers = signal<{ id: number; fullName: string; email: string; role: string }[]>([]);
  userSearchQuery = signal('');
  isLoadingUnassignedUsers = signal(false);

  /** A new company is being created (not an existing one edited). */
  isCreating = computed(() => !this.isEditMode() || !this.accountId());

  /** An existing company without an abas customer number: its orders cannot be sent to abas. */
  missingCode = computed(() => !this.isCreating() && !this.account().code?.trim());

  // Validation state
  touched = signal<Record<string, boolean>>({});
  errors = computed(() => {
    const account = this.account();
    const errs: Record<string, string> = {};
    if (!account.name?.trim()) errs['name'] = 'Title is required';
    // The abas customer number: required for a new company; an existing one may have none.
    const code = account.code?.trim() ?? '';
    if (!code) {
      if (this.isCreating()) errs['code'] = 'Code is required';
    } else if (code.length < 2) errs['code'] = 'Code must be at least 2 characters';
    if ((account.purchaseLimit ?? 0) < 0) errs['purchaseLimit'] = 'Purchase limit cannot be negative';
    const ccError = emailListError(this.orderConfirmationCc(), MAX_ORDER_CONFIRMATION_COPIES);
    if (ccError) errs['orderConfirmationCc'] = ccError;
    const bccError = emailListError(this.orderConfirmationBcc(), MAX_ORDER_CONFIRMATION_COPIES);
    if (bccError) errs['orderConfirmationBcc'] = bccError;
    return errs;
  });

  /**
   * Purchase limit minus open (unpaid) payments; null when no limit is set.
   * `amountSpent` is server-computed from unpaid orders and read-only here.
   */
  remainingLimit = computed<number | null>(() => {
    const { purchaseLimit = 0, amountSpent = 0 } = this.account();
    return purchaseLimit > 0 ? purchaseLimit - amountSpent : null;
  });

  // Table actions
  userActions: TableAction[] = [
    { id: 'edit', label: 'Edit', icon: 'pencil' },
    { id: 'remove', label: 'Remove from client', icon: 'trash', variant: 'danger' }
  ];

  addressActions: TableAction[] = [
    { id: 'edit', label: 'Edit', icon: 'pencil' },
    { id: 'delete', label: 'Delete', icon: 'trash', variant: 'danger' }
  ];

  orderActions: TableAction[] = [
    { id: 'view', label: 'View', icon: 'eye' },
    { id: 'edit', label: 'Edit', icon: 'pencil' }
  ];

  managedClientActions: TableAction[] = [
    { id: 'edit', label: 'Edit', icon: 'pencil' },
    { id: 'remove', label: 'Remove', icon: 'trash', variant: 'danger' }
  ];

  ngOnInit(): void {
    // Load countries for dropdowns
    this.loadCountries();
    this.setupManagedClientSearch();

    // Referring-page context; re-read on every navigation (incl. agent -> managed client -> back)
    this.route.queryParamMap
      .pipe(takeUntil(this.destroy$))
      .subscribe(qp => {
        // Only allow in-app admin targets, never external/arbitrary URLs.
        const rt = qp.get('returnTo');
        this.returnTo.set(rt && rt.startsWith('/admin/') ? rt : null);
        // ?tab=addresses: after creating a client we land here so the next step
        // (adding the delivery address it needs) is in front of the admin.
        if (qp.get('tab') === 'addresses') {
          this.activeTab.set('addresses');
        }
      });

    // Subscribe to route param/data changes to handle navigation between add/edit
    // (and between the customers and agents sections, which share this component)
    combineLatest([this.route.paramMap, this.route.data])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([params, data]) => {
        const routeKind: AccountKind = data['kind'] === 'agent' ? 'agent' : 'customer';
        const accountId = params.get('id');
        if (accountId && accountId !== 'new') {
          this.accountId.set(accountId);
          this.isEditMode.set(true);
          this.kind.set(routeKind); // provisional until the company is loaded
          this.loadAccount(accountId);
        } else {
          // New account mode - reset to empty state of the section we add from
          this.accountId.set(null);
          this.isEditMode.set(false);
          this.resetForm(routeKind);
        }
      });
  }

  ngAfterViewInit(): void {
    this.initColumns();
    this.cdr.detectChanges();
  }

  private initColumns(): void {
    // Users columns
    this.usersColumns = [
      { key: 'id', label: 'Id', width: '88px' },
      { key: 'fullName', label: 'Name' },
      { key: 'email', label: 'Email' },
      { key: 'role', label: 'Role', width: '140px', template: this.userRoleTemplate },
      { key: 'isActive', label: 'Status', width: '104px', template: this.userStatusTemplate },
      { key: 'actions', label: '', width: '64px', template: this.userActionsTemplate }
    ];

    // Addresses columns
    this.addressesColumns = [
      { key: 'id', label: 'Id', width: '88px' },
      { key: 'street', label: 'Street' },
      { key: 'city', label: 'City' },
      { key: 'country', label: 'Country' },
      { key: 'isBilling', label: 'Billing', width: '104px', template: this.addressBillingTemplate },
      { key: 'isDelivery', label: 'Show as delivery', width: '140px', template: this.addressDeliveryTemplate },
      { key: 'actions', label: '', width: '64px', template: this.addressActionsTemplate }
    ];

    // Shop orders columns
    this.shopOrdersColumns = [
      { key: 'orderId', label: 'Order ID', width: '100px' },
      { key: 'dateCreated', label: 'Date Created', width: '140px' },
      { key: 'internalRef', label: 'Internal reference number' },
      { key: 'customer', label: 'Customer', width: '200px', template: this.orderCustomerTemplate },
      { key: 'partsOrdered', label: 'Parts ordered', width: '120px', align: 'right' },
      { key: 'amount', label: 'Amount', width: '120px', align: 'right' },
      { key: 'status', label: 'Status', width: '120px', template: this.orderStatusTemplate },
      { key: 'actions', label: '', width: '64px', template: this.orderActionsTemplate }
    ];

    // Managed clients columns
    this.managedClientsColumns = [
      { key: 'id', label: 'Id', width: '88px' },
      { key: 'name', label: 'Name' },
      { key: 'code', label: 'Code', width: '160px' },
      { key: 'actions', label: '', width: '64px', template: this.managedClientActionsTemplate }
    ];

    // Manual entries columns (same as shop orders)
    this.manualEntriesColumns = [
      { key: 'orderId', label: 'Order ID', width: '100px' },
      { key: 'dateCreated', label: 'Date Created', width: '140px' },
      { key: 'internalRef', label: 'Internal reference number' },
      { key: 'customer', label: 'Customer', width: '200px', template: this.orderCustomerTemplate },
      { key: 'partsOrdered', label: 'Parts ordered', width: '120px', align: 'right' },
      { key: 'status', label: 'Status', width: '120px', template: this.orderStatusTemplate },
      { key: 'actions', label: '', width: '64px', template: this.orderActionsTemplate }
    ];

  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private resetForm(kind: AccountKind): void {
    this.kind.set(kind);
    this.account.set({ ...EMPTY_ACCOUNT });
    this.clientUsers.set([]);
    this.addresses.set([]);
    this.addressesLoaded.set(false);
    this.addressesLoadFailed.set(false);
    this.ordersLoadFailed.set(false);
    this.shopOrders.set([]);
    this.ordersPage.set(1);
    this.ordersTotalItems.set(0);
    this.ordersClientId = null;
    this.manualEntries.set([]);
    this.isActive.set(true);
    this.isClientAgent.set(kind === 'agent');
    this.orderConfirmationCcText.set('');
    this.orderConfirmationBccText.set('');
    this.setSavedManagedClients([]);
    this.activeTab.set('users');
    this.touched.set({});
    this.markClean();
    this.cdr.markForCheck();
  }

  /** Where Back / "Save and continue" land: the referring page when given, else the list of this kind. */
  private exitUrl(): string {
    return this.returnTo() ?? this.listUrl();
  }

  /** Detail page of a company in the section matching its kind. */
  private detailUrl(id: number | string, kind: AccountKind = this.kind()): string {
    return `/admin/${kind === 'agent' ? 'agents' : 'customers'}/${id}/edit`;
  }

  private serializeForm(account: Account, isActive: boolean, isClientAgent: boolean): string {
    // The copies as lists: a different spacing or separator is no change.
    const copies = { cc: this.orderConfirmationCc(), bcc: this.orderConfirmationBcc() };
    return JSON.stringify({ account, isActive, isClientAgent, copies });
  }

  /** Take the current form state as the clean baseline for isDirty(). */
  private markClean(): void {
    this.savedSnapshot.set(this.serializeForm(this.account(), this.isActive(), this.isClientAgent()));
  }

  /** True when leaving is fine: nothing unsaved, or the user agreed to discard. */
  private confirmLeaveIfDirty(): boolean {
    return !this.isDirty() || confirm('You have unsaved changes. Leave this page?');
  }

  private loadCountries(): void {
    this.countryService.getAllCountries().subscribe({
      next: (response) => {
        this.countries.set(
          (response.member || []).map(c => ({ id: c.id, name: c.name, code: c.code }))
        );
      },
      error: (err) => this.logger.error('Error loading countries:', err)
    });
  }

  /** Loads the company again after a failed load. */
  retryLoad(): void {
    const id = this.accountId();
    if (id) {
      this.loadAccount(id);
    }
  }

  private loadAccount(id: string): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.touched.set({});
    this.ordersPage.set(1);

    // Users and addresses only depend on the route id, so load them in
    // parallel with the client itself instead of waiting for it.
    this.loadClientUsers(id);
    this.loadClientAddresses(id);

    this.clientService.getClient(id).subscribe({
      next: (client) => {
        this.account.set(this.mapClientToAccount(client));
        this.manualEntries.set([]);
        this.isActive.set(client.isActive ?? true);
        this.isClientAgent.set(client.isClientAgent ?? false);
        this.orderConfirmationCcText.set((client.orderConfirmationCc ?? []).join(', '));
        this.orderConfirmationBccText.set((client.orderConfirmationBcc ?? []).join(', '));
        this.kind.set(client.isClientAgent ? 'agent' : 'customer');
        this.setManagedClientsFromDetail(client);
        this.markClean();
        this.isLoading.set(false);
        this.cdr.markForCheck();

        // The company's orders, by its id: a company may have no abas customer number.
        this.loadClientOrders(client.id);
      },
      error: (err) => {
        this.logger.error('Error loading client:', err);
        this.loadError.set(loadFailureMessage(err, 'company'));
        this.markClean(); // nothing editable was loaded, so nothing can be lost on Back
        this.isLoading.set(false);
        this.cdr.markForCheck();
      }
    });
  }

  /** Requests the addresses again after a failed load. */
  retryLoadAddresses(): void {
    const id = this.accountId();
    if (id) {
      this.loadClientAddresses(id);
    }
  }

  private loadClientAddresses(clientId: string): void {
    this.addressesLoadFailed.set(false);
    this.addressService.getAddressesByClient(clientId).subscribe({
      next: (addresses) => {
        this.addresses.set(this.mapClientAddressesToAddresses(addresses));
        this.addressesLoaded.set(true);
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.logger.error('Error loading addresses:', err);
        this.addresses.set([]);
        // Unknown state: don't claim the client has no address
        this.addressesLoaded.set(false);
        this.addressesLoadFailed.set(true);
        this.cdr.markForCheck();
      }
    });
  }

  private loadClientUsers(clientId: string): void {
    this.userService.getUsers({ 'client.id': clientId, itemsPerPage: 100 }).subscribe({
      next: (response) => {
        const users = (response.member || []).map((u: any) => ({
          id: u.id,
          fullName: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || '-',
          email: u.email ?? '',
          role: (u.roles || []).includes('ROLE_ADMIN') ? 'Admin' :
                (u.roles || []).includes('ROLE_CLIENT_ADMIN') ? 'Client Admin' :
                (u.roles || []).includes('ROLE_USER_CLIENT_AGENT') ? 'Agent' :
                (u.roles || []).includes('ROLE_FINANCE') ? 'Finance' :
                (u.roles || []).includes('ROLE_CLIENT') ? 'Client' : 'User',
          isActive: u.isActive ?? true
        }));
        this.clientUsers.set(users);
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.logger.error('Error loading users:', err);
        this.clientUsers.set([]);
      }
    });
  }

  private mapClientAddressesToAddresses(clientAddresses: ClientAddress[]): Address[] {
    return clientAddresses.map(addr => ({
      id: addr.id,
      street: addr.street,
      city: addr.city,
      postalCode: addr.postalCode ?? '',
      countryId: addr.country?.id ? String(addr.country.id) : '',
      country: addr.country?.name ?? '',
      isBilling: addr.isBilling,
      isDelivery: addr.isDelivery,
      isActive: addr.isActive ?? true
    }));
  }

  private loadClientOrders(clientId: number): void {
    this.ordersClientId = clientId;
    this.orderService.getOrders({
      page: this.ordersPage(),
      itemsPerPage: this.ordersItemsPerPage,
      'order[createdAt]': 'desc',
      // The orders that belong to this company (also those an agent placed for it),
      // not the orders of its current users: a user moved elsewhere takes none along.
      'client.id': clientId
    }).subscribe({
      next: (response) => {
        this.shopOrders.set(this.mapOrdersToShopOrders(response.orders));
        this.ordersTotalItems.set(response.totalOrders || 0);
        this.ordersLoadFailed.set(false);
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.logger.error('Error loading orders:', err);
        this.shopOrders.set([]);
        this.ordersTotalItems.set(0);
        this.ordersLoadFailed.set(true);
        this.cdr.markForCheck();
      }
    });
  }

  /** Requests the orders of the company again after a failed load. */
  retryLoadOrders(): void {
    if (this.ordersClientId !== null) {
      this.loadClientOrders(this.ordersClientId);
    }
  }

  onOrdersPageChange(page: number): void {
    this.ordersPage.set(page);
    if (this.ordersClientId !== null) {
      this.loadClientOrders(this.ordersClientId);
    }
  }

  private mapOrdersToShopOrders(orders: Order[]): ShopOrder[] {
    return orders.map(order => ({
      // Same column semantics as the main shop-orders list: numeric id first,
      // ORD-... number as the internal reference.
      orderId: order.id,
      type: order.isDraft ? 'manual' : 'order',
      dateCreated: new Date(order.createdAt).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      }),
      internalRef: order.orderNumber,
      customer: {
        name: order.user ? `${order.user.firstName ?? ''} ${order.user.lastName ?? ''}`.trim() || order.user.email : 'Unknown',
        initials: order.user ? this.getInitials(order.user.firstName, order.user.lastName) : '??'
      },
      partsOrdered: order.totalQuantity ?? order.itemsCount ?? 0,
      amount: formatMoney(order.totalAmount, order.currency),
      status: order.status,
      statusLabel: this.orderStatusLabel(order.status),
      statusVariant: this.orderStatusVariant(order.status)
    }));
  }

  private getInitials(firstName?: string, lastName?: string): string {
    const first = firstName?.charAt(0)?.toUpperCase() ?? '';
    const last = lastName?.charAt(0)?.toUpperCase() ?? '';
    return first + last || '??';
  }

  // Canonical order status labels/colors; keep in sync with shop-orders list.
  private orderStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      'draft': 'Draft',
      'new': 'New',
      'in_process': 'In process',
      'waiting_for_payment': 'Waiting for payment',
      'paid': 'Paid',
      'ready_for_shipment': 'Ready for shipment',
      'shipped': 'Shipped',
      'delivered': 'Delivered',
      'canceled': 'Canceled',
      'reversal': 'Reversal'
    };
    return labels[status] || status;
  }

  private orderStatusVariant(status: string): BadgeVariant {
    const variants: Record<string, BadgeVariant> = {
      'draft': 'secondary',
      'new': 'info',
      'in_process': 'warning',
      'waiting_for_payment': 'orange',
      'paid': 'success',
      'ready_for_shipment': 'teal',
      'shipped': 'blue',
      'delivered': 'success',
      'canceled': 'danger',
      'reversal': 'dark'
    };
    return variants[status] || 'secondary';
  }

  private mapClientToAccount(c: ClientDetail): Account {
    return {
      id: c.id,
      code: c.code ?? '',
      vatNumber: c.vatNumber ?? '',
      name: c.name ?? '',
      email: c.email ?? '',
      status: c.isActive ? 'active' : 'inactive',
      isActive: c.isActive,
      phone: c.phoneNumber ?? '',
      otherPhone: c.otherPhone ?? '',
      otherEmail: c.otherEmail ?? '',
      fax: c.fax ?? '',
      web: c.web ?? '',
      purchaseLimit: c.purchaseLimit ? parseFloat(c.purchaseLimit) : 0,
      amountSpent: c.amountSpent ? parseFloat(c.amountSpent) : 0,
      vatExempt: c.vatExempt ?? false,
    };
  }

  // Computed values
  totalUsers = computed(() => this.clientUsers().length);
  totalAddresses = computed(() => this.addresses().length);
  totalShopOrders = computed(() => this.ordersTotalItems());
  totalManualEntries = computed(() => this.manualEntries().length);
  totalManagedClients = computed(() => this.managedClients().length);
  // Get current tab count
  currentTabCount = computed(() => {
    switch (this.activeTab()) {
      case 'users': return this.totalUsers();
      case 'addresses': return this.totalAddresses();
      case 'shop-orders': return this.totalShopOrders();
      case 'manual-entries': return this.totalManualEntries();
      case 'managed-clients': return this.totalManagedClients();
      default: return 0;
    }
  });

  // Get add button text based on active tab
  addButtonText = computed(() => {
    switch (this.activeTab()) {
      case 'users': return 'Add user';
      case 'addresses': return 'Add address';
      case 'shop-orders': return 'Add order';
      case 'manual-entries': return 'Add entry';
      case 'managed-clients': return 'Add customer';
      default: return 'Add';
    }
  });

  /** Users, addresses and customers are stored against the company, so it has to exist first. */
  canAddTabItems = computed(() => this.isEditMode() && !!this.accountId());

  saveFirstHint = computed(() => {
    switch (this.activeTab()) {
      case 'addresses': return 'Save the company first to add addresses.';
      case 'managed-clients': return 'Save the company first to add customers.';
      default: return 'Save the company first to add users.';
    }
  });

  onActiveChange(value: boolean): void {
    this.isActive.set(value);
  }

  onVatExemptChange(value: boolean): void {
    this.account.update(a => ({ ...a, vatExempt: value }));
  }

  onClientAgentChange(value: boolean): void {
    this.isClientAgent.set(value);
    if (!value && this.activeTab() === 'managed-clients') {
      // The tab disappears when the flag is off: fall back to a visible tab
      this.activeTab.set('users');
    }
  }

  updateAccount(field: keyof Account, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.account.update(a => ({ ...a, [field]: value }));
    this.touched.update(t => ({ ...t, [field]: true }));
  }

  /** The order confirmation copies as typed; checked once the field is left (or on save). */
  updateCopies(field: 'orderConfirmationCc' | 'orderConfirmationBcc', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    (field === 'orderConfirmationCc' ? this.orderConfirmationCcText : this.orderConfirmationBccText).set(value);
  }

  markTouched(field: string): void {
    this.touched.update(t => ({ ...t, [field]: true }));
  }

  markAllTouched(): void {
    this.touched.set({
      name: true, code: true, email: true, purchaseLimit: true,
      orderConfirmationCc: true, orderConfirmationBcc: true,
    });
  }

  getError(field: string): string {
    return this.touched()[field] ? (this.errors()[field] || '') : '';
  }

  onTabChange(tabId: string): void {
    this.activeTab.set(tabId);
  }

  toggleDropdown(id: number | string): void {
    if (this.openDropdownId() === id) {
      this.openDropdownId.set(null);
    } else {
      this.openDropdownId.set(id);
    }
  }

  closeDropdown(): void {
    this.openDropdownId.set(null);
  }

  onUserActionClick(event: ActionClickEvent): void {
    const user = event.row as { id: number; fullName: string; email: string };
    switch (event.actionId) {
      case 'edit':
        this.router.navigate(['/admin/users', user.id, 'edit']);
        this.closeDropdown();
        break;
      case 'remove':
        this.removeUserFromClient(user);
        this.closeDropdown();
        break;
    }
  }

  private removeUserFromClient(user: { id: number }): void {
    this.userService.updateUser(String(user.id), { client: null } as any).subscribe({
      next: () => {
        this.clientUsers.update(users => users.filter(u => u.id !== user.id));
        this.toastService.success('User removed from client');
        this.cdr.markForCheck();
      },
      error: (err) => this.logger.error('Error removing user:', err)
    });
  }

  onAddressActionClick(event: ActionClickEvent): void {
    const address = event.row as Address;
    switch (event.actionId) {
      case 'edit':
        this.openAddressModal(address);
        this.closeDropdown();
        break;
      case 'delete':
        this.deleteAddress(address);
        this.closeDropdown();
        break;
    }
  }

  onOrderActionClick(event: ActionClickEvent): void {
    const order = event.row as ShopOrder;
    this.closeDropdown();
    switch (event.actionId) {
      case 'view':
      case 'edit':
        this.router.navigate(['/admin/shop-orders', order.orderId, 'edit']);
        break;
    }
  }

  onSave(): void {
    this.saveAccount(false);
  }

  onSaveAndContinue(): void {
    this.saveAccount(true);
  }

  private saveAccount(navigateToList: boolean): void {
    this.markAllTouched();

    const account = this.account();
    const validationErrors = this.errors();

    if (Object.keys(validationErrors).length > 0) {
      this.cdr.detectChanges();
      return;
    }
    if (this.isSaving()) return;

    const data: Record<string, unknown> = {
      // An existing company may have no abas customer number: empty is sent as null.
      code: account.code?.trim() || null,
      name: account.name?.trim() ?? '',
      email: account.email?.trim() || null,
      vatNumber: account.vatNumber?.trim() || null,
      phoneNumber: account.phone?.trim() || null,
      otherPhone: account.otherPhone?.trim() || null,
      otherEmail: account.otherEmail?.trim() || null,
      fax: account.fax?.trim() || null,
      web: account.web?.trim() || null,
      // The API treats null as "no limit"; an empty or zero field must not be stored as "0".
      purchaseLimit: account.purchaseLimit ? account.purchaseLimit.toString() : null,
      isActive: this.isActive(),
      isClientAgent: this.isClientAgent(),
      vatExempt: account.vatExempt ?? false,
      orderConfirmationCc: this.orderConfirmationCc(),
      orderConfirmationBcc: this.orderConfirmationBcc()
    };

    const isCreating = this.isCreating();
    const operation = isCreating
      ? this.clientService.createClient(data as any)
      : this.clientService.updateClient(this.accountId()!, data as any);

    this.isSaving.set(true);
    operation.pipe(finalize(() => { this.isSaving.set(false); this.cdr.markForCheck(); })).subscribe({
      next: (result) => {
        this.toastService.success('Saved successfully');
        this.markClean();
        // The toggle may have moved the company to the other section
        this.kind.set(this.isClientAgent() ? 'agent' : 'customer');
        if (navigateToList) {
          this.router.navigateByUrl(this.exitUrl());
        } else if (isCreating && result?.id) {
          // After creating, navigate to edit page for the new company, keeping
          // the referring-page context so a later Back/Save still returns there
          this.router.navigate([this.detailUrl(result.id)], {
            queryParams: { tab: 'addresses', ...(this.returnTo() ? { returnTo: this.returnTo() } : {}) }
          });
        }
        // If editing and not navigating, just stay on page (data already saved)
      },
      error: (error) => {
        this.logger.error('Error saving account:', error);
        this.toastService.error('Failed to save account');
      }
    });
  }

  onAddTabItem(): void {
    if (!this.canAddTabItems()) return;
    if (this.activeTab() === 'addresses') {
      this.openAddressModal();
    } else if (this.activeTab() === 'users') {
      this.openUserModal();
    } else if (this.activeTab() === 'managed-clients') {
      this.openManagedClientModal();
    }
  }

  /**
   * Create a brand-new user for THIS client: the user form pre-assigns the
   * company and returns to this page after saving (instead of the users list).
   */
  onCreateNewUser(): void {
    const id = this.accountId();
    if (!id) return;
    this.router.navigate(['/admin/users/new'], {
      queryParams: { clientId: id, returnTo: this.detailUrl(id) }
    });
  }

  // ---- Managed clients = the agent's customers (agents only) ----

  /**
   * Build the managed-clients table from the detail response. Prefer the
   * server-side `managedClientSummaries` (id/name/code); fall back to the bare
   * `managedClients` IRIs / embedded objects when the API does not send them.
   */
  private setManagedClientsFromDetail(client: ClientDetail): void {
    if (Array.isArray(client.managedClientSummaries)) {
      this.setSavedManagedClients(
        client.managedClientSummaries.map(s => ({ id: s.id, name: s.name, code: s.code ?? '' }))
      );
      return;
    }

    const raw: Array<string | { id?: number; name?: string; code?: string | null }> =
      Array.isArray(client.managedClients) ? client.managedClients : [];
    const rows = raw
      .map((m): ManagedClientRow | null => {
        if (typeof m === 'string') {
          const id = this.idFromIri(m);
          return Number.isNaN(id) ? null : { id, name: `Client #${id}`, code: '' };
        }
        return typeof m?.id === 'number'
          ? { id: m.id, name: m.name || `Client #${m.id}`, code: m.code ?? '' }
          : null;
      })
      .filter((r): r is ManagedClientRow => r !== null);
    this.setSavedManagedClients(rows);
  }

  /** Shows the list the server holds and remembers it for a rollback. */
  private setSavedManagedClients(rows: ManagedClientRow[]): void {
    this.savedManagedClients = rows;
    this.managedClients.set(rows);
  }

  private idFromIri(iri: string): number {
    const match = iri.match(/\/(\d+)(?:\/)?$/);
    return match ? Number(match[1]) : NaN;
  }

  /**
   * Debounced server-side lookup for the picker: customers only (an agent cannot
   * manage another agent), partial name match, first 50 sorted by name.
   * switchMap drops stale responses while the user keeps typing.
   */
  private setupManagedClientSearch(): void {
    this.managedClientSearch$.pipe(
      debounceTime(300),
      tap(() => {
        this.isLoadingAvailableClients.set(true);
        this.cdr.markForCheck();
      }),
      switchMap(term => this.clientService.getClients({
        page: 1,
        itemsPerPage: 50,
        isClientAgent: false,
        'order[name]': 'asc',
        ...(term ? { name: term } : {})
      }).pipe(
        // A failed lookup must not end the search stream of the picker.
        catchError(error => {
          this.logger.error('Error loading customers:', error);
          this.toastService.error('The customers could not be loaded');
          this.isLoadingAvailableClients.set(false);
          this.cdr.markForCheck();
          return EMPTY;
        })
      )),
      takeUntil(this.destroy$)
    ).subscribe(res => {
      this.availableClients.set((res.clients || []).map(c => ({ id: c.id, name: c.name, code: c.code ?? '' })));
      this.isLoadingAvailableClients.set(false);
      this.cdr.markForCheck();
    });
  }

  openManagedClientModal(): void {
    this.isManagedClientModalOpen.set(true);
    this.managedClientSearchQuery.set('');
    this.availableClients.set([]);
    this.isLoadingAvailableClients.set(true);
    this.managedClientSearch$.next('');
  }

  onManagedClientSearchChange(event: Event): void {
    const term = (event.target as HTMLInputElement).value;
    this.managedClientSearchQuery.set(term);
    this.managedClientSearch$.next(term.trim());
  }

  addManagedClient(client: ManagedClientRow): void {
    this.managedClients.update(list => [...list, client]);
    this.persistManagedClients();
  }

  onManagedClientActionClick(event: ActionClickEvent): void {
    this.closeDropdown();
    const row = event.row as ManagedClientRow;
    switch (event.actionId) {
      case 'edit':
        this.openManagedClient(row);
        break;
      case 'remove':
        this.removeManagedClient(row);
        break;
    }
  }

  /** Open the customer's own detail page; its Back / Save return to this agent. */
  private openManagedClient(row: { id: number }): void {
    const agentId = this.accountId();
    if (!agentId || !this.confirmLeaveIfDirty()) return;
    this.router.navigate([this.detailUrl(row.id, 'customer')], {
      queryParams: { returnTo: this.detailUrl(agentId, 'agent') }
    });
  }

  removeManagedClient(client: { id: number }): void {
    this.managedClients.update(list => list.filter(c => c.id !== client.id));
    this.persistManagedClients();
  }

  /** Persist the managed-clients relation via PATCH (sends IRIs). */
  private persistManagedClients(): void {
    const clientId = this.accountId();
    if (!clientId) {
      return;
    }
    const sent = this.managedClients();
    const request = ++this.managedClientsRequest;
    const managedClients = sent.map(c => `/api/v1/clients/${c.id}`);
    this.clientService.updateClient(clientId, { managedClients }).subscribe({
      next: () => {
        this.savedManagedClients = sent;
        this.toastService.success('Customers updated');
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.logger.error('Error updating managed clients:', err);
        // A newer request already carries this change; only the latest failure restores the table.
        if (request === this.managedClientsRequest) {
          this.managedClients.set(this.savedManagedClients);
        }
        this.toastService.error('Failed to update customers');
        this.cdr.markForCheck();
      }
    });
  }

  // User assignment modal methods
  openUserModal(): void {
    this.isUserModalOpen.set(true);
    this.userSearchQuery.set('');
    this.loadUnassignedUsers();
  }

  closeUserModal(): void {
    this.isUserModalOpen.set(false);
    this.unassignedUsers.set([]);
    this.filteredUnassignedUsers.set([]);
    this.userSearchQuery.set('');
  }

  private loadUnassignedUsers(): void {
    this.isLoadingUnassignedUsers.set(true);
    this.userService.getUsers({ hasClient: false, itemsPerPage: 200 }).subscribe({
      next: (response) => {
        const assignedIds = new Set(this.clientUsers().map(u => u.id));
        const users = (response.member || [])
          .filter((u: any) => !assignedIds.has(u.id))
          .map((u: any) => ({
            id: u.id,
            fullName: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || '-',
            email: u.email ?? '',
            role: (u.roles || []).includes('ROLE_ADMIN') ? 'Admin' :
                  (u.roles || []).includes('ROLE_CLIENT_ADMIN') ? 'Client Admin' :
                  (u.roles || []).includes('ROLE_USER_CLIENT_AGENT') ? 'Agent' :
                  (u.roles || []).includes('ROLE_FINANCE') ? 'Finance' :
                  (u.roles || []).includes('ROLE_CLIENT') ? 'Client' : 'User'
          }));
        this.unassignedUsers.set(users);
        this.filteredUnassignedUsers.set(users);
        this.isLoadingUnassignedUsers.set(false);
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.logger.error('Error loading unassigned users:', err);
        this.isLoadingUnassignedUsers.set(false);
        this.cdr.markForCheck();
      }
    });
  }

  onUserSearchChange(event: Event): void {
    const query = (event.target as HTMLInputElement).value.toLowerCase().trim();
    this.userSearchQuery.set(query);
    if (!query) {
      this.filteredUnassignedUsers.set(this.unassignedUsers());
    } else {
      this.filteredUnassignedUsers.set(
        this.unassignedUsers().filter(u =>
          u.fullName.toLowerCase().includes(query) ||
          u.email.toLowerCase().includes(query)
        )
      );
    }
  }

  assignUserToClient(user: { id: number; fullName: string; email: string; role: string }): void {
    const clientId = this.accountId();
    if (!clientId) return;

    this.userService.updateUser(String(user.id), { client: `/api/v1/clients/${clientId}` } as any).subscribe({
      next: () => {
        this.clientUsers.update(users => [...users, { ...user, isActive: true }]);
        this.unassignedUsers.update(users => users.filter(u => u.id !== user.id));
        this.filteredUnassignedUsers.update(users => users.filter(u => u.id !== user.id));
        this.toastService.success(`${user.fullName} assigned to client`);
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.logger.error('Error assigning user:', err);
        this.toastService.error('Failed to assign user');
      }
    });
  }

  navigateToCreateUser(): void {
    const account = this.account();
    this.closeUserModal();
    this.router.navigate(['/admin/users/new'], {
      queryParams: { clientId: account.id, clientName: account.name }
    });
  }

  // Address modal methods
  openAddressModal(address?: Address): void {
    this.selectedAddress.set(address || null);
    this.isAddressModalOpen.set(true);
    this.cdr.markForCheck();
  }

  /** From the missing-address banner: Addresses tab + the form with "Delivery address" preselected. */
  onAddDeliveryAddress(): void {
    this.activeTab.set('addresses');
    // Without an id the modal stays in "Add" mode; only the delivery toggle is prefilled.
    this.selectedAddress.set({ street: '', city: '', postalCode: '', countryId: '', isBilling: false, isDelivery: true });
    this.isAddressModalOpen.set(true);
    this.cdr.markForCheck();
  }

  closeAddressModal(): void {
    this.isAddressModalOpen.set(false);
    this.selectedAddress.set(null);
    this.cdr.markForCheck();
  }

  onAddressSave(formData: AddressFormData): void {
    this.isAddressSaving.set(true);
    const clientId = this.accountId();

    if (!clientId) {
      this.logger.error('Cannot save address: no client ID');
      this.isAddressSaving.set(false);
      return;
    }

    const countryIri = formData.countryId ? `/api/v1/countries/${formData.countryId}` : undefined;

    if (formData.id !== undefined) {
      this.addressService.updateAddress(String(formData.id), {
        street: formData.street,
        city: formData.city,
        // A merge patch drops the stored value only for an explicit null.
        postalCode: formData.postalCode?.trim() || null,
        country: countryIri,
        isBilling: formData.isBilling,
        isDelivery: formData.isDelivery
      }).subscribe({
        next: () => {
          this.loadClientAddresses(clientId);
          this.isAddressSaving.set(false);
          this.closeAddressModal();
        },
        error: (err) => {
          this.logger.error('Error updating address:', err);
          this.isAddressSaving.set(false);
        }
      });
    } else {
      this.addressService.createAddressForClient(clientId, {
        street: formData.street,
        city: formData.city,
        postalCode: formData.postalCode || undefined,
        country: countryIri,
        isBilling: formData.isBilling,
        isDelivery: formData.isDelivery
      }).subscribe({
        next: () => {
          this.loadClientAddresses(clientId);
          this.isAddressSaving.set(false);
          this.closeAddressModal();
        },
        error: (err) => {
          this.logger.error('Error creating address:', err);
          this.isAddressSaving.set(false);
        }
      });
    }
  }

  deleteAddress(address: Address): void {
    this.addressService.deleteAddress(String(address.id)).subscribe({
      next: () => {
        this.addresses.update(addresses =>
          addresses.filter(a => a.id !== address.id)
        );
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.logger.error('Error deleting address:', err);
      }
    });
  }

  goBack(): void {
    if (!this.confirmLeaveIfDirty()) return;
    this.router.navigateByUrl(this.exitUrl());
  }

  updatePurchaseLimit(event: Event): void {
    const value = parseFloat((event.target as HTMLInputElement).value) || 0;
    this.account.update(a => ({ ...a, purchaseLimit: value }));
    this.touched.update(t => ({ ...t, purchaseLimit: true }));
  }

  formatCurrency(value: number | undefined): string {
    if (value === undefined) return '-';
    return `€ ${value.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}
