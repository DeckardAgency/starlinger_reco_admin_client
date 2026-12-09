import { Component, ChangeDetectionStrategy, ChangeDetectorRef, signal, computed, ViewChild, TemplateRef, AfterViewInit, OnInit, inject, DestroyRef } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, of, switchMap, catchError } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { DataTableComponent, TableColumn, SortEvent } from '@app/ui-kit/organisms/data-table/data-table.component';
import { BadgeComponent } from '@app/ui-kit/atoms/badge/badge.component';
import { IconComponent } from '@app/ui-kit/atoms/icon/icon.component';
import { BreadcrumbsComponent } from '@app/ui-kit/molecules/breadcrumbs/breadcrumbs.component';
import {
  ListHeaderComponent,
  TableFooterComponent,
  TableActionsDropdownComponent,
  TableCheckboxSelectionComponent,
  TableAction
} from '@app/ui-kit/molecules';
import { AdminUser, AdminUserRoleType, ADMIN_USER_ROLE_OPTIONS } from '@core/models/admin-user.model';
import { UserService } from '@core/services/http/user.service';
import { AlertService } from '@services/alert.service';
import { User, USER_ROLES } from '@core/models';
import { MobileFooterComponent } from '@app/ui-kit/molecules/mobile-footer/mobile-footer.component';
import { ColumnSelectorComponent, ColumnDefinition } from '@shared/components/column-selector/column-selector.component';
import { ColumnSettingsService } from '@core/services/column-settings.service';
import { LoggerService } from '@core/services/logger.service';
import { ApiFeedbackService } from '@core/services/api-feedback.service';

// Filter types
type HasClientFilter = 'all' | 'yes' | 'no';

interface RoleOption {
  value: string;
  label: string;
}

@Component({
  selector: 'app-users-list',
  standalone: true,
  imports: [
    DatePipe,
    IconComponent,
    BadgeComponent,
    FormsModule,
    DataTableComponent,
    BreadcrumbsComponent,
    ListHeaderComponent,
    TableFooterComponent,
    TableActionsDropdownComponent,
    TableCheckboxSelectionComponent,
    MobileFooterComponent,
    ColumnSelectorComponent
  ],
  templateUrl: './users-list.component.html',
  styleUrls: ['./users-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UsersListComponent implements OnInit, AfterViewInit {
  private readonly logger = inject(LoggerService);
  private readonly apiFeedback = inject(ApiFeedbackService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private userService = inject(UserService);
  private alertService = inject(AlertService);
  private destroyRef = inject(DestroyRef);
  private columnSettingsService = inject(ColumnSettingsService);

  private searchSubject = new Subject<string>();
  private loadRequest$ = new Subject<void>();

  @ViewChild('checkboxTemplate') checkboxTemplate!: TemplateRef<any>;
  @ViewChild('checkboxHeaderTemplate') checkboxHeaderTemplate!: TemplateRef<any>;
  @ViewChild('actionsTemplate') actionsTemplate!: TemplateRef<any>;
  @ViewChild('nameTemplate') nameTemplate!: TemplateRef<any>;
  @ViewChild('roleTemplate') roleTemplate!: TemplateRef<any>;
  @ViewChild('lastLoginTemplate') lastLoginTemplate!: TemplateRef<any>;

  // Search state
  searchQuery = signal('');

  // Loading state
  isLoading = signal(true);
  /** The last load failed: the table shows an error state instead of "no results". */
  loadFailed = signal(false);

  // Sort state
  sortColumn = signal<string | null>(null);
  sortDirection = signal<'asc' | 'desc' | null>(null);

  // Filter state
  hasClientFilter: HasClientFilter = 'all';
  roleFilter = 'all';
  /** Users without any functional role (can sign in, cannot use the webshop); shown above the table. */
  noRoleCount = signal(0);

  // Filter options
  hasClientOptions: { value: HasClientFilter; label: string }[] = [
    { value: 'all', label: 'All Users' },
    { value: 'yes', label: 'With Company' },
    { value: 'no', label: 'Without Company' }
  ];

  roleOptions: RoleOption[] = [
    { value: 'all', label: 'All Roles' },
    { value: USER_ROLES.ADMIN, label: 'Admin' },
    { value: USER_ROLES.CLIENT_ADMIN, label: 'Client Admin' },
    { value: USER_ROLES.CLIENT, label: 'Client' },
    { value: USER_ROLES.USER_CLIENT_AGENT, label: 'Agent' },
    { value: USER_ROLES.FINANCE, label: 'Finance' },
    // Accounts without any functional role (can sign in, cannot use the webshop)
    { value: 'none', label: 'No role' }
  ];

  // Dropdown state
  openDropdownId = signal<number | null>(null);

  // Header dropdown state
  isHeaderDropdownOpen = signal(false);

  // Selection state
  selectAll = signal(false);

  // Column selector
  readonly COLUMN_STORAGE_KEY = 'users';
  columnDefs: ColumnDefinition[] = [];
  private allColumns: TableColumn[] = [];
  columns: TableColumn[] = [];

  // Table actions for dropdown. Deactivate ends access and keeps the history; Delete
  // works only for users without history (the API answers 409 otherwise).
  private readonly activeUserActions: TableAction[] = [
    { id: 'edit', label: 'Edit', icon: 'pencil' },
    { id: 'deactivate', label: 'Deactivate', icon: 'x-circle' },
    { id: 'delete', label: 'Delete', icon: 'trash', variant: 'danger' }
  ];
  private readonly inactiveUserActions: TableAction[] = [
    { id: 'edit', label: 'Edit', icon: 'pencil' },
    { id: 'activate', label: 'Activate', icon: 'check' },
    { id: 'delete', label: 'Delete', icon: 'trash', variant: 'danger' }
  ];

  rowActions(user: AdminUser): TableAction[] {
    return user.isActive ? this.activeUserActions : this.inactiveUserActions;
  }

  // Pagination
  currentPage = signal(1);
  itemsPerPage = signal(30);
  totalItems = signal(0);

  // Computed pagination display
  showingFrom = computed(() => this.totalItems() === 0 ? 0 : (this.currentPage() - 1) * this.itemsPerPage() + 1);
  showingTo = computed(() => Math.min(this.currentPage() * this.itemsPerPage(), this.totalItems()));

  // Data
  users = signal<AdminUser[]>([]);

  constructor() {
    this.searchSubject.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(query => {
      this.searchQuery.set(query);
      this.currentPage.set(1);
      this.loadUsers();
    });

    // Single request pipeline: switchMap cancels any in-flight request when a
    // new load is triggered, so stale responses can never overwrite newer ones.
    this.loadRequest$.pipe(
      switchMap(() => this.userService.getUsers(this.buildLoadParams()).pipe(
        catchError(error => {
          this.logger.error('Failed to load users:', error);
          return of(null);
        })
      )),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(response => {
      if (response) {
        const items = (response.member || []).map(u => this.mapUserToAdminUser(u));
        this.users.set(items);
        this.totalItems.set(response.totalItems || 0);
      } else {
        this.users.set([]);
        this.totalItems.set(0);
      }
      this.loadFailed.set(!response);
      this.isLoading.set(false);
      this.cdr.markForCheck();
    });
  }

  ngOnInit(): void {
    this.loadAttentionCount();
    this.loadUsers();
  }

  /** Requests the current page again after a failed load. */
  retryLoad(): void {
    this.loadUsers();
  }

  private loadUsers(): void {
    this.isLoading.set(true);
    this.loadRequest$.next();
  }

  private buildLoadParams(): Record<string, string | number | boolean> {
    const params: Record<string, string | number | boolean> = {
      page: this.currentPage(),
      itemsPerPage: this.itemsPerPage()
    };

    // Apply search (OR filter: email, firstName, lastName)
    const query = this.searchQuery().trim();
    if (query) {
      params['search'] = query;
    }

    // Apply hasClient filter
    if (this.hasClientFilter === 'yes') {
      params['hasClient'] = true;
    } else if (this.hasClientFilter === 'no') {
      params['hasClient'] = false;
    }

    // Apply role filter ('none' = server-side hasRole=false, see NoRoleFilter)
    if (this.roleFilter === 'none') {
      params['hasRole'] = false;
    } else if (this.roleFilter !== 'all') {
      params['roles'] = this.roleFilter;
    }

    // Apply sorting
    const sortCol = this.sortColumn();
    const sortDir = this.sortDirection();
    if (sortCol && sortDir) {
      // The API has no combined name to sort by; the column shows the first name first.
      params[`order[${sortCol === 'name' ? 'firstName' : sortCol}]`] = sortDir;
    }

    return params;
  }

  private mapUserToAdminUser(user: User): AdminUser {
    return {
      id: user.id,
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      username: user.username || '',
      email: user.email,
      role: this.mapRolesToAdminRole(user.roles),
      // Only an explicit false is inactive: older responses carry no flag.
      isActive: user.isActive !== false,
      lastLoginAt: user.lastLoginAt ?? null,
      selected: false
    };
  }

  private mapRolesToAdminRole(roles: string[]): AdminUserRoleType | null {
    if (!roles || roles.length === 0) return null;
    if (roles.includes('ROLE_ADMIN')) return 'admin';
    if (roles.includes('ROLE_CLIENT_ADMIN')) return 'client_admin';
    // Agent before finance/client: it is the more specific role.
    if (roles.includes('ROLE_USER_CLIENT_AGENT')) return 'client_agent';
    // Finance before client: finance accounts are notification-only and must
    // not read as regular webshop clients in the list.
    if (roles.includes('ROLE_FINANCE')) return 'finance';
    if (roles.includes('ROLE_CLIENT')) return 'client';
    // ROLE_USER only: can log in but can do nothing. The list flags it as "No role".
    return null;
  }

  ngAfterViewInit(): void {
    this.initColumns();
    this.cdr.detectChanges();
  }

  private initColumns(): void {
    const defaultColumnDefs: ColumnDefinition[] = [
      { key: 'id', label: 'Id', visible: true, locked: true },
      { key: 'name', label: 'Name', visible: true, locked: true },
      { key: 'email', label: 'Email', visible: true },
      { key: 'username', label: 'Username', visible: true },
      { key: 'role', label: 'Role', visible: true },
      { key: 'lastLoginAt', label: 'Last login', visible: true }
    ];

    this.columnDefs = this.columnSettingsService.loadColumns(this.COLUMN_STORAGE_KEY, defaultColumnDefs);

    this.allColumns = [
      { key: 'checkbox', label: '', sortable: false, width: '56px', template: this.checkboxTemplate, headerTemplate: this.checkboxHeaderTemplate },
      { key: 'id', label: 'id', sortable: true, width: '112px' },
      { key: 'name', label: 'Name', sortable: true, template: this.nameTemplate },
      { key: 'email', label: 'Email', sortable: true },
      { key: 'username', label: 'Username', sortable: true },
      { key: 'role', label: 'Role', sortable: false, template: this.roleTemplate },
      { key: 'lastLoginAt', label: 'Last login', sortable: false, template: this.lastLoginTemplate },
      { key: 'actions', label: '', sortable: false, width: '64px', template: this.actionsTemplate }
    ];

    this.applyColumnVisibility();
  }

  onColumnsChange(columns: ColumnDefinition[]): void {
    this.columnDefs = columns;
    this.columnSettingsService.saveColumns(this.COLUMN_STORAGE_KEY, columns);
    this.applyColumnVisibility();
    this.cdr.markForCheck();
  }

  private applyColumnVisibility(): void {
    const visibleKeys = new Set(this.columnDefs.filter(c => c.visible).map(c => c.key));
    this.columns = this.allColumns.filter(col =>
      ['checkbox', 'actions'].includes(col.key) || visibleKeys.has(col.key)
    );
  }

  onSearchChange(query: string): void {
    this.searchSubject.next(query);
  }

  onHasClientFilterChange(value: HasClientFilter): void {
    this.hasClientFilter = value;
    this.currentPage.set(1);
    this.loadUsers();
  }

  onRoleFilterChange(value: string): void {
    this.roleFilter = value;
    this.currentPage.set(1);
    this.loadUsers();
  }

  private loadAttentionCount(): void {
    this.userService.getUsers({ hasRole: false, itemsPerPage: 1 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(response => {
        this.noRoleCount.set(response.totalItems || 0);
        this.cdr.markForCheck();
      });
  }

  onSortChange(event: SortEvent): void {
    this.sortColumn.set(event.column);
    this.sortDirection.set(event.direction);
    this.currentPage.set(1);
    this.loadUsers();
  }

  onAddUser(): void {
    this.router.navigate(['/admin/users/new']);
  }

  toggleDropdown(userId: number, event: Event | void): void {
    if (event) {
      (event as Event).stopPropagation();
    }
    if (this.openDropdownId() === userId) {
      this.openDropdownId.set(null);
    } else {
      this.openDropdownId.set(userId);
    }
  }

  closeDropdown(): void {
    this.openDropdownId.set(null);
    this.isHeaderDropdownOpen.set(false);
  }

  onActionClick(event: { action: TableAction; row: unknown }): void {
    const user = event.row as AdminUser;
    switch (event.action.id) {
      case 'edit':
        this.onEdit(user);
        break;
      case 'deactivate':
      case 'activate':
        this.setActive(user, event.action.id === 'activate');
        break;
      case 'delete':
        this.onDelete(user);
        break;
    }
  }

  /** Switches the account on or off; the API audits it and ends the user's sessions. */
  private setActive(user: AdminUser, active: boolean): void {
    this.closeDropdown();
    this.userService.updateUser(String(user.id), { isActive: active }).subscribe({
      next: () => this.loadUsers(),
      error: (error) => this.apiFeedback.failed(active ? 'Failed to activate user' : 'Failed to deactivate user', error)
    });
  }

  onEdit(user: AdminUser): void {
    this.router.navigate(['/admin/users', user.id, 'edit']);
    this.closeDropdown();
  }

  async onDelete(user: AdminUser): Promise<void> {
    const confirmed = await this.alertService.confirm(`Are you sure you want to delete "${user.firstName} ${user.lastName}"?`, 'Delete');
    if (!confirmed) {
      this.closeDropdown();
      return;
    }
    this.userService.deleteUser(String(user.id)).subscribe({
      next: () => {
        this.loadUsers();
      },
      error: (error) => this.apiFeedback.failed('Failed to delete user', error)
    });
    this.closeDropdown();
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
    this.loadUsers();
  }

  onHeaderDropdownToggle(isOpen: boolean): void {
    this.isHeaderDropdownOpen.set(isOpen);
    if (isOpen) {
      this.openDropdownId.set(null);
    }
  }

  onSelectAll(): void {
    const updated = this.users().map(u => ({ ...u, selected: true }));
    this.users.set(updated);
    this.selectAll.set(true);
  }

  onSelectNone(): void {
    const updated = this.users().map(u => ({ ...u, selected: false }));
    this.users.set(updated);
    this.selectAll.set(false);
  }

  toggleUserSelection(user: AdminUser): void {
    const updated = this.users().map(u =>
      u.id === user.id ? { ...u, selected: !u.selected } : u
    );
    this.users.set(updated);
    this.selectAll.set(updated.every(u => u.selected));
  }

  getFullName(user: AdminUser): string {
    return `${user.firstName} ${user.lastName}`;
  }

  formatRole(role: string | null): string {
    if (!role) return '-';
    // Single source of truth for role display names (also drives the role selects).
    return ADMIN_USER_ROLE_OPTIONS.find(o => o.id === role)?.name
      ?? role.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }

  onExport(): void {
    this.userService.exportToExcel().subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `users-${new Date().toISOString().slice(0, 10)}.xlsx`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: (err) => this.apiFeedback.failed('Failed to export the users', err)
    });
  }
}
