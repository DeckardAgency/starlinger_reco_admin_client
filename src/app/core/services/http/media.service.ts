import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpEvent } from '@angular/common/http';
import { Observable } from 'rxjs';
import { MediaItem } from '@models/media.model';
import {environment} from "@env/environment";

@Injectable({
    providedIn: 'root'
})
export class MediaService {
    private apiUrl = `${environment.apiBaseUrl}/api/v1/media_items`;
    private httpOptions = {
        headers: new HttpHeaders({
            'Accept': 'application/ld+json'
        })
    };

    constructor(private http: HttpClient) {}

    /** Uploads a file. The returned stream emits HTTP events so callers can track progress. */
    uploadFile(file: File): Observable<HttpEvent<MediaItem>> {
        const formData = new FormData();
        formData.append('file', file);

        // For file uploads, we don't set Content-Type because the browser will
        // automatically set the correct multipart/form-data Content-Type with boundary
        return this.http.post<MediaItem>(this.apiUrl, formData, {
            headers: this.httpOptions.headers,
            reportProgress: true,
            observe: 'events'
        });
    }

    getMediaItem(id: string): Observable<MediaItem> {
        return this.http.get<MediaItem>(`${this.apiUrl}/${id}`, this.httpOptions);
    }

    deleteMediaItem(id: string): Observable<any> {
        return this.http.delete<any>(`${this.apiUrl}/${id}`, this.httpOptions);
    }

    getMediaItems(): Observable<any> {
        return this.http.get<any>(this.apiUrl, this.httpOptions);
    }

    updateMediaItem(id: string, data: Partial<MediaItem>): Observable<MediaItem> {
        return this.http.patch<MediaItem>(`${this.apiUrl}/${id}`, data, {
            headers: new HttpHeaders({
                'Content-Type': 'application/merge-patch+json',
                'Accept': 'application/ld+json'
            })
        });
    }

    /**
     * Download a file as a blob (avoids CORS issues by using HttpClient)
     */
    downloadFile(url: string): Observable<Blob> {
        const fullUrl = url.startsWith('http') ? url : `${environment.apiBaseUrl}${url}`;
        return this.http.get(fullUrl, { responseType: 'blob' });
    }
}
