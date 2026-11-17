import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '@env/environment';

export interface DashboardOrder {
    id: string;
    orderNumber: string;
    status: string;
    createdAt: string;
    totalAmount: number;
    currency?: string;
    itemsCount?: number;
    totalQuantity?: number;
    user?: {
        id: string;
        firstName: string;
        lastName: string;
        email: string;
        client?: {
            companyName: string;
        };
    };
}

export interface StatusDistribution {
    status: string;
    count: number;
    label: string;
}

export interface OrderStatusDistributionResponse {
    distribution: StatusDistribution[];
    total: number;
}

@Injectable({
    providedIn: 'root'
})
export class DashboardService {
    private apiUrl = environment.apiBaseUrl;

    constructor(private http: HttpClient) {}

    getRecentOrders(limit: number = 5): Observable<DashboardOrder[]> {
        const params = new HttpParams()
            .set('itemsPerPage', limit.toString())
            .set('order[createdAt]', 'desc')
            .set('isDraft', 'false');

        return this.http.get<any>(`${this.apiUrl}${environment.apiPath}/orders`, { params }).pipe(
            map(response => response.member || [])
        );
    }

    getOrderStatusDistribution(): Observable<OrderStatusDistributionResponse> {
        return this.http.get<OrderStatusDistributionResponse>(
            `${this.apiUrl}${environment.apiPath}/dashboard/order-status-distribution`
        );
    }

    getStatusLabel(status: string): string {
        const statusLabels: Record<string, string> = {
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
        return statusLabels[status] || status;
    }

    getStatusClass(status: string): string {
        const statusClasses: Record<string, string> = {
            'draft': 'status--draft',
            'new': 'status--new',
            'in_process': 'status--in-process',
            'waiting_for_payment': 'status--waiting-for-payment',
            'paid': 'status--paid',
            'ready_for_shipment': 'status--ready-for-shipment',
            'shipped': 'status--shipped',
            'delivered': 'status--delivered',
            'canceled': 'status--canceled',
            'reversal': 'status--reversal'
        };
        return statusClasses[status] || 'status--default';
    }
}
