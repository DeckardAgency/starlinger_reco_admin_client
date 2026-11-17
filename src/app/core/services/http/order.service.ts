import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, catchError } from 'rxjs';
import { map } from 'rxjs/operators';
import { Order, OrdersResponse, TransformedOrdersResponse } from '@models/order.model';
import {environment} from "@env/environment";
import { LoggerService } from '@core/services/logger.service';

@Injectable({
    providedIn: 'root'
})
export class OrderService {
    private apiUrl = `${environment.apiBaseUrl}${environment.apiPath}/orders`;

    constructor(private http: HttpClient, private logger: LoggerService) {}

    getOrders(
        params: Record<string, string | number | boolean> = {}
    ): Observable<TransformedOrdersResponse> {
        const mergedParams = { page: 1, itemsPerPage: 30, ...params };
        let httpParams = new HttpParams();

        Object.keys(mergedParams).forEach(key => {
            const value = (mergedParams as any)[key];
            if (key === 'status[]') {
                // Handle array status params - already appended individually
                httpParams = httpParams.append('status[]', String(value));
            } else {
                httpParams = httpParams.set(key, String(value));
            }
        });

        const page = Number(mergedParams['page']) || 1;

        return this.http.get<OrdersResponse>(this.apiUrl, { params: httpParams }).pipe(
            map(response => {
                const ordersResponse: TransformedOrdersResponse = {
                    orders: response.member || [],
                    totalOrders: response.totalItems || 0,
                    pagination: {
                        first: response.view?.first,
                        last: response.view?.last,
                        next: response.view?.next,
                        previous: response.view?.previous
                    },
                    currentPage: page,
                    totalPages: this.extractTotalPages(response)
                };

                return ordersResponse;
            })
            // Errors reach the caller: an empty page would read as "there are no orders".
        );
    }

    getOrder(id: string): Observable<Order> {
        return this.http.get<Order>(`${this.apiUrl}/${id}`);
    }

    updateOrder(id: string, updateData: Partial<Order>): Observable<Order> {

        const options = {
            headers: new HttpHeaders({
                'Content-Type': 'application/merge-patch+json',
                'Accept': 'application/ld+json'
            })
        };

        return this.http.patch<Order>(
            `${this.apiUrl}/${id}`,
            updateData,
            options
        ).pipe(
            catchError(error => {
                this.logger.error('Error updating order:', error);
                throw error;
            })
        );
    }

    /**
     * Exports the non-draft orders to Excel. The endpoint reads only the order number
     * search and the status filter; it never exports drafts and applies its own order.
     */
    exportOrdersToExcel(filters: { orderNumber?: string; status?: string[] } = {}): Observable<Blob> {
        let params = new HttpParams();

        if (filters.orderNumber) {
            params = params.set('orderNumber', filters.orderNumber);
        }
        (filters.status ?? []).forEach(status => {
            params = params.append('status[]', status);
        });

        return this.http.get(
            `${environment.apiBaseUrl}/api/orders/export/excel`,
            {
                headers: new HttpHeaders({
                    'Accept': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                }),
                params: params,
                responseType: 'blob'
            }
        ).pipe(
            catchError(error => {
                this.logger.error('Error exporting to Excel:', error);
                throw error;
            })
        );
    }

    private extractTotalPages(response: OrdersResponse): number {
        // If view.last contains pagination info, try to extract page number
        if (response.view?.last) {
            const lastPageUrl = response.view.last;
            const pageMatch = lastPageUrl.match(/[?&]page=(\d+)/);
            if (pageMatch && pageMatch[1]) {
                return parseInt(pageMatch[1], 10);
            }
        }
        // Fallback: If we have totalItems and can estimate pages (assuming default page size)
        if (response.totalItems) {
            // Assuming 30 items per page as default
            const itemsPerPage = 30;
            return Math.ceil(response.totalItems / itemsPerPage);
        }
        return 1;
    }

    /**
     * Trigger a fresh DHL API call for the order's tracking number; persists new events.
     */
    refreshTracking(orderId: string): Observable<{ created: number; events: any[] }> {
        return this.http.post<{ created: number; events: any[] }>(
            `${this.apiUrl}/${orderId}/tracking/refresh`,
            {}
        );
    }

    exportOrderPdf(orderId: string): Observable<Blob> {
        return this.http.get(
            `${this.apiUrl}/${orderId}/export/pdf`,
            {
                headers: new HttpHeaders({
                    'Accept': 'application/pdf'
                }),
                responseType: 'blob'
            }
        );
    }
}
