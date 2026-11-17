import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { ClientAddress, CreateAddressDto, UpdateAddressDto } from '@models/client.model';
import { environment } from '@env/environment';

export interface AddressesResponse {
    '@context'?: string;
    '@id'?: string;
    '@type'?: string;
    member: ClientAddress[];
    totalItems: number;
}

@Injectable({
    providedIn: 'root'
})
export class AddressService {
    private apiUrl = `${environment.apiBaseUrl}${environment.apiPath}/addresses`;
    private httpOptions = {
        headers: new HttpHeaders({
            'Content-Type': 'application/ld+json',
            'Accept': 'application/ld+json'
        })
    };

    constructor(private http: HttpClient) {}

    getAddressesByClient(clientId: string): Observable<ClientAddress[]> {
        const url = `${environment.apiBaseUrl}${environment.apiPath}/clients/${clientId}/addresses`;
        // Errors reach the caller: an empty list would read as "this client has no addresses".
        return this.http.get<AddressesResponse>(url).pipe(
            map(response => response.member || [])
        );
    }

    createAddress(addressData: CreateAddressDto): Observable<ClientAddress> {
        return this.http.post<ClientAddress>(this.apiUrl, addressData, this.httpOptions);
    }

    createAddressForClient(clientId: string, addressData: Omit<CreateAddressDto, 'client'>): Observable<ClientAddress> {
        const data: CreateAddressDto = {
            ...addressData,
            client: `/api/v1/clients/${clientId}`
        };
        return this.createAddress(data);
    }

    updateAddress(id: string, addressData: UpdateAddressDto): Observable<ClientAddress> {
        return this.http.patch<ClientAddress>(`${this.apiUrl}/${id}`, addressData, {
            headers: new HttpHeaders({
                'Content-Type': 'application/merge-patch+json',
                'Accept': 'application/ld+json'
            })
        });
    }

    deleteAddress(id: string): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}/${id}`);
    }
}
