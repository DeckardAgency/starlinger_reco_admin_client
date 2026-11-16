import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, map, of, catchError } from 'rxjs';
import {
    Client,
    ClientDetail,
    ClientsResponse,
    TransformedClientsResponse,
    CreateClientDto,
    UpdateClientDto
} from '@models/client.model';
import { environment } from '@env/environment';
import { LoggerService } from '@core/services/logger.service';

@Injectable({
    providedIn: 'root'
})
export class ClientService {
    private apiUrl = `${environment.apiBaseUrl}/api/v1/clients`;
    private httpOptions = {
        headers: new HttpHeaders({
            'Content-Type': 'application/ld+json',
            'Accept': 'application/ld+json'
        })
    };

    constructor(private http: HttpClient, private logger: LoggerService) {}

    /**
     * Get clients with pagination, sorting and filtering
     * Transforms the API response format to match what components expect
     */
    getClients(
        params: Record<string, string | number | boolean> = {}
    ): Observable<TransformedClientsResponse> {
        const mergedParams = { page: 1, itemsPerPage: 30, ...params };
        let httpParams = new HttpParams();

        Object.keys(mergedParams).forEach(key => {
            httpParams = httpParams.set(key, String((mergedParams as any)[key]));
        });

        const page = Number(mergedParams['page']) || 1;

        return this.http.get<ClientsResponse>(this.apiUrl, { params: httpParams }).pipe(
            map(response => this.transformClientsResponse(response, page)),
            catchError(error => {
                this.logger.error('API error:', error);
                return of({
                    clients: [],
                    totalClients: 0,
                    pagination: {},
                    currentPage: page,
                    totalPages: 1
                });
            })
        );
    }

    getClient(id: string): Observable<ClientDetail> {
        return this.http.get<ClientDetail>(`${this.apiUrl}/${id}`);
    }

    createClient(clientData: CreateClientDto): Observable<Client> {
        return this.http.post<Client>(this.apiUrl, clientData, this.httpOptions);
    }

    /**
     * Update an existing client (partial update)
     */
    updateClient(id: string, clientData: UpdateClientDto): Observable<Client> {
        return this.http.patch<Client>(`${this.apiUrl}/${id}`, clientData, {
            headers: new HttpHeaders({
                'Content-Type': 'application/merge-patch+json',
                'Accept': 'application/ld+json'
            })
        });
    }

    deleteClient(id: string): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}/${id}`);
    }

    private transformClientsResponse(response: ClientsResponse, currentPage: number): TransformedClientsResponse {
        return {
            clients: response.member || [],
            totalClients: response.totalItems || 0,
            pagination: {
                first: response.view?.first,
                last: response.view?.last,
                next: response.view?.next,
                previous: response.view?.previous
            },
            currentPage: currentPage,
            totalPages: this.extractTotalPages(response)
        };
    }

    private extractTotalPages(response: ClientsResponse): number {
        if (response.view?.last) {
            const lastPageUrl = response.view.last;
            const pageMatch = lastPageUrl.match(/[?&]page=(\d+)/);
            if (pageMatch && pageMatch[1]) {
                return parseInt(pageMatch[1], 10);
            }
        }

        // Fallback: calculate based on total items (assuming 30 items per page)
        if (response.totalItems) {
            const itemsPerPage = 30;
            return Math.ceil(response.totalItems / itemsPerPage);
        }

        return 1;
    }

    exportToExcel(
        sortField?: string,
        sortDirection?: 'asc' | 'desc',
        searchQuery?: string
    ): Observable<Blob> {
        let params = new HttpParams();

        if (sortField && sortDirection) {
            params = params.set(`order[${sortField}]`, sortDirection);
        }
        if (searchQuery) {
            params = params.set('name', searchQuery);
        }

        return this.http.get(
            `${environment.apiBaseUrl}/api/clients/export/excel`,
            {
                headers: new HttpHeaders({
                    'Accept': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                }),
                params,
                responseType: 'blob'
            }
        );
    }
}
