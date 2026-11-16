import { Component, ChangeDetectionStrategy, ChangeDetectorRef, signal, computed, ViewChild, TemplateRef, AfterViewInit, OnInit, inject, DestroyRef } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, of, switchMap, catchError } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { DataTableComponent, TableColumn, SortEvent } from '@app/ui-kit/organisms/data-table/data-table.component';
import { BreadcrumbsComponent } from '@app/ui-kit/molecules/breadcrumbs/breadcrumbs.component';
import {
  ListHeaderComponent,
  TableFooterComponent,
  TableActionsDropdownComponent,
  TableCheckboxSelectionComponent,
  TableAction
} from '@app/ui-kit/molecules';
import { ToggleComponent } from '@app/ui-kit/atoms/toggle/toggle.component';
import { PaymentType } from '@core/models/payment-type.model';
import { PaymentTypeService } from '@core/services/http/payment-type.service';
import { AlertService } from '@services/alert.service';
import { MobileFooterComponent } from '@app/ui-kit/molecules/mobile-footer/mobile-footer.component';
import { ColumnSelectorComponent, ColumnDefinition } from '@shared/components/column-selector/column-selector.component';
import { ColumnSettingsService } from '@core/services/column-settings.service';
import { LoggerService } from '@core/services/logger.service';
import { ApiFeedbackService } from '@core/services/api-feedback.service';
import { settleAll } from '@shared/utils/settle-all.utils';
import { updateRowOptimistically } from '@shared/utils/optimistic-update.utils';

@Component({
  selector: 'app-payment-types-list',
  standalone: true,
  imports: [
    DataTableComponent,
    BreadcrumbsComponent,
    ListHeaderComponent,
    TableFooterComponent,
    TableActionsDropdownComponent,
    TableCheckboxSelectionComponent,
    ToggleComponent,
    MobileFooterComponent,
    ColumnSelectorComponent
  ],
  templateUrl: './payment-types-list.component.html',
  styleUrls: ['./payment-types-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentTypesListComponent implements OnInit, AfterViewInit {
  private readonly logger = inject(LoggerService);
  private readonly apiFeedback = inject(ApiFeedbackService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private paymentTypeService = inject(PaymentTypeService);
  private alertService = inject(AlertService);
  private destroyRef = inject(DestroyRef);
  private columnSettingsService = inject(ColumnSettingsService);

  @ViewChild('checkboxTemplate') checkboxTemplate!: TemplateRef<any>;
  @ViewChild('checkboxHeaderTemplate') checkboxHeaderTemplate!: TemplateRef<any>;
  @ViewChild('activeTemplate') activeTemplate!: TemplateRef<any>;
  @ViewChild('actionsTemplate') actionsTemplate!: TemplateRef<any>;

  // Search state
  searchQuery = signal('');
  private searchSubject = new Subject<string>();
  private loadRequest$ = new Subject<void>();

  // Pagination state
  currentPage = signal(1);
  itemsPerPage = signal(30);
  totalItems = signal(0);

  // Loading state
  isLoading = signal(true);
  /** The last load failed: the table shows an error state instead of "no results". */
  loadFailed = signal(false);

  // Sort state
  sortColumn = signal<string | null>(null);
  sortDirection = signal<'asc' | 'desc' | null>(null);

  // Dropdown state
  openDropdownId = signal<number | null>(null);

  // Header dropdown state
  isHeaderDropdownOpen = signal(false);

  // Selection state
  selectAll = signal(false);

  selectedCount = computed(() => this.paymentTypes().filter(p => p.selected).length);
  hasSelected = computed(() => this.selectedCount() > 0);

  // Pagination display
  showingFrom = computed(() => this.totalItems() === 0 ? 0 : (this.currentPage() - 1) * this.itemsPerPage() + 1);
  showingTo = computed(() => Math.min(this.currentPage() * this.itemsPerPage(), this.totalItems()));

  // Column selector
  readonly COLUMN_STORAGE_KEY = 'payment-types';
  columnDefs: ColumnDefinition[] = [];
  private allColumns: TableColumn[] = [];

  // Table columns
  columns: TableColumn[] = [];

  // Table actions for dropdown
  tableActions: TableAction[] = [
    { id: 'edit', label: 'Edit', icon: 'pencil' },
    { id: 'delete', label: 'Delete', icon: 'trash', variant: 'danger' }
  ];

  // Data
  paymentTypes = signal<PaymentType[]>([]);

  constructor() {
    this.searchSubject.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(query => {
      this.searchQuery.set(query);
      this.currentPage.set(1);
      this.loadPaymentTypes();
    });

    // Single request pipeline: switchMap cancels any in-flight request when a
    // new load is triggered, so stale responses can never overwrite newer ones.
    this.loadRequest$.pipe(
      switchMap(() => this.paymentTypeService.getPaymentTypes(this.buildLoadParams()).pipe(
        catchError(error => {
          this.logger.error('Failed to load payment types:', error);
          return of(null);
        })
      )),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(response => {
      if (response) {
        const items = (response.member || []).map(p => ({ ...p, selected: false, documents: p.documents || [] }));
        this.paymentTypes.set(items);
        this.totalItems.set(response.totalItems || 0);
      } else {
        this.paymentTypes.set([]);
        this.totalItems.set(0);
      }
      this.loadFailed.set(!response);
      this.isLoading.set(false);
      this.cdr.markForCheck();
    });
  }

  ngOnInit(): void {
    this.loadPaymentTypes();
  }

  /** Requests the current page again after a failed load. */
  retryLoad(): void {
    this.loadPaymentTypes();
  }

  private loadPaymentTypes(): void {
    this.isLoading.set(true);
    this.loadRequest$.next();
  }

  private buildLoadParams(): Record<string, string | number | boolean> {
    const params: Record<string, string | number | boolean> = {
      page: this.currentPage(),
      itemsPerPage: this.itemsPerPage(),
    };

    const query = this.searchQuery().trim();
    if (query) {
      params['name'] = query;
    }

    const sortCol = this.sortColumn();
    const sortDir = this.sortDirection();
    if (sortCol && sortDir) {
      params[`order[${sortCol}]`] = sortDir;
    }

    return params;
  }

  ngAfterViewInit(): void {
    this.initColumns();
    this.cdr.detectChanges();
  }

  private initColumns(): void {
    const defaultColumnDefs: ColumnDefinition[] = [
      { key: 'id', label: 'ID', visible: true },
      { key: 'name', label: 'Name', visible: true, locked: true },
      { key: 'isActive', label: 'Active', visible: true }
    ];

    this.columnDefs = this.columnSettingsService.loadColumns(this.COLUMN_STORAGE_KEY, defaultColumnDefs);

    this.allColumns = [
      { key: 'checkbox', label: '', sortable: false, width: '56px', template: this.checkboxTemplate, headerTemplate: this.checkboxHeaderTemplate },
      { key: 'id', label: 'ID', sortable: true, width: '112px' },
      { key: 'name', label: 'Name', sortable: true },
      { key: 'isActive', label: 'Active', sortable: true, width: '192px', template: this.activeTemplate },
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
      col.key === 'actions' || col.key === 'checkbox' || visibleKeys.has(col.key)
    );
  }

  onSearchChange(query: string): void {
    this.searchSubject.next(query);
  }

  onSortChange(event: SortEvent): void {
    this.sortColumn.set(event.column);
    this.sortDirection.set(event.direction);
    this.currentPage.set(1);
    this.loadPaymentTypes();
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
    this.loadPaymentTypes();
  }

  onAddPaymentType(): void {
    this.router.navigate(['/admin/payment-types/new']);
  }

  toggleDropdown(paymentTypeId: number): void {
    if (this.openDropdownId() === paymentTypeId) {
      this.openDropdownId.set(null);
    } else {
      this.openDropdownId.set(paymentTypeId);
    }
  }

  closeDropdown(): void {
    this.openDropdownId.set(null);
    this.isHeaderDropdownOpen.set(false);
  }

  onActionClick(event: { action: TableAction; row: unknown }): void {
    const paymentType = event.row as PaymentType;
    switch (event.action.id) {
      case 'edit':
        this.onEdit(paymentType);
        break;
      case 'delete':
        this.onDelete(paymentType);
        break;
    }
  }

  onEdit(paymentType: PaymentType): void {
    this.router.navigate(['/admin/payment-types', paymentType.id, 'edit']);
    this.closeDropdown();
  }

  async onDelete(paymentType: PaymentType): Promise<void> {
    const confirmed = await this.alertService.confirm(`Are you sure you want to delete "${paymentType.name}"?`, 'Delete');
    if (!confirmed) {
      this.closeDropdown();
      return;
    }
    this.paymentTypeService.deletePaymentType(String(paymentType.id)).subscribe({
      next: () => {
        this.loadPaymentTypes();
      },
      error: (error) => this.apiFeedback.failed('Failed to delete payment type', error)
    });
    this.closeDropdown();
  }

  async onBulkDelete(): Promise<void> {
    const selected = this.paymentTypes().filter(p => p.selected);
    if (selected.length === 0) return;
    const confirmed = await this.alertService.confirm(`Are you sure you want to delete ${selected.length} payment type(s)?`, 'Delete');
    if (!confirmed) return;

    settleAll(selected.map(p => this.paymentTypeService.deletePaymentType(String(p.id)))).subscribe(batch => {
      this.selectAll.set(false);
      this.loadPaymentTypes();
      this.apiFeedback.deletesFailed('payment types', batch);
    });
  }

  onHeaderDropdownToggle(isOpen: boolean): void {
    this.isHeaderDropdownOpen.set(isOpen);
    if (isOpen) {
      this.openDropdownId.set(null);
    }
  }

  onSelectAll(): void {
    const updated = this.paymentTypes().map(p => ({ ...p, selected: true }));
    this.paymentTypes.set(updated);
    this.selectAll.set(true);
  }

  onSelectNone(): void {
    const updated = this.paymentTypes().map(p => ({ ...p, selected: false }));
    this.paymentTypes.set(updated);
    this.selectAll.set(false);
  }

  togglePaymentTypeSelection(paymentType: PaymentType): void {
    const updated = this.paymentTypes().map(p =>
      p.id === paymentType.id ? { ...p, selected: !p.selected } : p
    );
    this.paymentTypes.set(updated);
    this.selectAll.set(updated.every(p => p.selected));
  }

  toggleActive(paymentType: PaymentType, value: boolean): void {
    updateRowOptimistically(
      this.paymentTypes,
      paymentType.id,
      { isActive: value },
      this.paymentTypeService.updatePaymentType(String(paymentType.id), { isActive: value }),
      error => this.apiFeedback.failed('Failed to update payment type', error)
    );
  }
}
