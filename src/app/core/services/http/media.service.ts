import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpEvent, HttpEventType, HttpResponse } from '@angular/common/http';
import { Observable, from, of } from 'rxjs';
import { catchError, filter, map, mergeMap } from 'rxjs/operators';
import { MediaItem } from '@models/media.model';
import {environment} from "@env/environment";

/** Result of one file of a batch: the stored media item, or the error that rejected the file. */
export type UploadOutcome =
    | { file: File; media: MediaItem; error?: undefined }
    | { file: File; media: null; error: unknown };

@Injectable({
    providedIn: 'root'
})
export class MediaService {
    private apiUrl = `${environment.apiBaseUrl}${environment.apiPath}/media_items`;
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

    /**
     * Uploads every file on its own and emits one outcome per file. A rejected file is
     * reported as an outcome instead of an error, so the rest of the batch still completes.
     */
    uploadEach(files: File[]): Observable<UploadOutcome> {
        return from(files).pipe(
            mergeMap(file => this.uploadFile(file).pipe(
                filter((event): event is HttpResponse<MediaItem> => event.type === HttpEventType.Response),
                map((event): UploadOutcome => event.body
                    ? { file, media: event.body }
                    : { file, media: null, error: new Error('The upload returned no media item') }),
                catchError(error => of<UploadOutcome>({ file, media: null, error }))
            ))
        );
    }

    getMediaItem(id: string): Observable<MediaItem> {
        return this.http.get<MediaItem>(`${this.apiUrl}/${id}`, this.httpOptions);
    }

    deleteMediaItem(id: string): Observable<any> {
        return this.http.delete<any>(`${this.apiUrl}/${id}`, this.httpOptions);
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
