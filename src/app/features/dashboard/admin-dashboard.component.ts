import { Component, ChangeDetectionStrategy, ChangeDetectorRef, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subject, fromEvent, takeUntil } from 'rxjs';
import { PerformanceOverviewComponent } from '@shared/components/performance-overview/performance-overview.component';
import { IconComponent } from '@app/ui-kit';
import { DashboardService, DashboardOrder, StatusDistribution } from '@core/services/http/dashboard.service';
import { formatMoney } from '@shared/utils/money.utils';
import { LoggerService } from '@core/services/logger.service';
import { LoadErrorComponent } from '@app/ui-kit/molecules/load-error/load-error.component';

/** Precomputed display row so the template avoids per-row method calls. */
interface DashboardOrderRow {
    order: DashboardOrder;
    title: string;
    initials: string;
    amountLabel: string;
    statusLabel: string;
    statusClass: string;
    dateLabel: string;
}

@Component({
    selector: 'app-admin-dashboard',
    standalone: true,
    imports: [
        CommonModule,
        PerformanceOverviewComponent,
        IconComponent,
        LoadErrorComponent
    ],
    templateUrl: './admin-dashboard.component.html',
    styleUrls: ['./admin-dashboard.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
    private router = inject(Router);
    private dashboardService = inject(DashboardService);
    private cdr = inject(ChangeDetectorRef);
    private logger = inject(LoggerService);
    private destroy$ = new Subject<void>();

    isLoadingOrders = true;
    isLoadingDistribution = true;
    ordersLoadFailed = false;
    distributionLoadFailed = false;

    recentOrders: DashboardOrderRow[] = [];
    orderDistribution: StatusDistribution[] = [];
    totalOrders = 0;

    quickActions = [
        {
            icon: 'users',
            label: 'Customers',
            description: 'Manage customers',
            route: '/admin/customers/list',
            color: '#10b981'
        },
        {
            icon: 'package',
            label: 'Products',
            description: 'Manage products',
            route: '/admin/products/list',
            color: '#8b5cf6'
        },
        {
            icon: 'cart',
            label: 'Orders',
            description: 'Manage orders',
            route: '/admin/shop-orders/list',
            color: '#3b82f6'
        },
        {
            icon: 'user',
            label: 'Users',
            description: 'Manage users',
            route: '/admin/users/list',
            color: '#f59e0b'
        }
    ];

    // Keep in sync with the status badge palette in the shop-orders list/edit views
    statusColors: Record<string, string> = {
        'draft': '#9ca3af',
        'new': '#3B0075',
        'in_process': '#AD7F00',
        'waiting_for_payment': '#C2410C',
        'paid': '#15803d',
        'ready_for_shipment': '#0F766E',
        'shipped': '#1D4ED8',
        'delivered': '#237804',
        'canceled': '#DC2626',
        'reversal': '#18181B'
    };

    ngOnInit(): void {
        this.loadDashboardData();

        // Data is only fetched on route entry; refetch when the tab/window regains
        // focus so status changes made elsewhere show up without a manual reload.
        fromEvent(window, 'focus')
            .pipe(takeUntil(this.destroy$))
            .subscribe(() => this.loadDashboardData());
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }

    loadDashboardData(): void {
        this.dashboardService.getRecentOrders(5)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (orders) => {
                    this.ordersLoadFailed = false;
                    this.recentOrders = orders.map(order => this.mapOrderToRow(order));
                    this.isLoadingOrders = false;
                    this.cdr.markForCheck();
                },
                error: (error) => {
                    this.logger.error('Error loading recent orders:', error);
                    this.isLoadingOrders = false;
                    this.ordersLoadFailed = true;
                    this.cdr.markForCheck();
                }
            });

        this.dashboardService.getOrderStatusDistribution()
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (data) => {
                    this.distributionLoadFailed = false;
                    this.orderDistribution = data.distribution;
                    this.totalOrders = data.total;
                    this.isLoadingDistribution = false;
                    this.cdr.markForCheck();
                },
                error: (error) => {
                    this.logger.error('Error loading the order status distribution:', error);
                    this.isLoadingDistribution = false;
                    this.distributionLoadFailed = true;
                    this.cdr.markForCheck();
                }
            });
    }

    navigateTo(route: string): void {
        this.router.navigate([route]);
    }

    viewOrder(row: DashboardOrderRow): void {
        this.router.navigate(['/admin/shop-orders', row.order.id, 'edit']);
    }

    private mapOrderToRow(order: DashboardOrder): DashboardOrderRow {
        return {
            order,
            title: order.orderNumber || String(order.id),
            initials: this.getInitials(order),
            amountLabel: formatMoney(order.totalAmount, order.currency),
            statusLabel: this.dashboardService.getStatusLabel(order.status),
            statusClass: this.dashboardService.getStatusClass(order.status),
            dateLabel: this.formatDate(order.createdAt)
        };
    }

    getStatusColor(status: string): string {
        return this.statusColors[status] || '#6b7280';
    }

    getDistributionPercentage(count: number): number {
        if (this.totalOrders === 0) return 0;
        return Math.round((count / this.totalOrders) * 100);
    }

    formatDate(dateString: string): string {
        if (!dateString) return '-';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    getInitials(order: DashboardOrder): string {
        if (order.user) {
            const first = order.user.firstName?.charAt(0) || '';
            const last = order.user.lastName?.charAt(0) || '';
            return (first + last).toUpperCase() || order.user.email?.charAt(0).toUpperCase() || '?';
        }
        return '?';
    }
}
