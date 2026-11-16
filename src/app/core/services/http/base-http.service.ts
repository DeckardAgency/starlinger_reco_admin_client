import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

/** Common HTTP helpers (headers, params, URL building) shared by the API services. */
@Injectable()
export abstract class BaseHttpService {
  protected http = inject(HttpClient);
  protected apiUrl = `${environment.apiBaseUrl}${environment.apiPath}`;

  protected getJsonLdHeaders(): HttpHeaders {
    return new HttpHeaders()
      .set('Content-Type', 'application/ld+json')
      .set('Accept', 'application/ld+json');
  }

  /**
   * Get merge-patch headers for PATCH requests (required by API Platform)
   */
  protected getMergePatchHeaders(): HttpHeaders {
    return new HttpHeaders()
      .set('Content-Type', 'application/merge-patch+json')
      .set('Accept', 'application/ld+json');
  }

  protected getWithJsonLd<T>(url: string, params?: HttpParams): Observable<T> {
    return this.http.get<T>(url, {
      headers: this.getJsonLdHeaders(),
      params
    });
  }

  protected postWithJsonLd<T>(url: string, body: unknown): Observable<T> {
    return this.http.post<T>(url, body, {
      headers: this.getJsonLdHeaders()
    });
  }

  /**
   * PATCH request with merge-patch headers (required by API Platform)
   */
  protected patchWithJsonLd<T>(url: string, body: unknown): Observable<T> {
    return this.http.patch<T>(url, body, {
      headers: this.getMergePatchHeaders()
    });
  }

  protected deleteWithJsonLd<T>(url: string): Observable<T> {
    return this.http.delete<T>(url, {
      headers: this.getJsonLdHeaders()
    });
  }

  protected delete<T>(url: string): Observable<T> {
    return this.http.delete<T>(url);
  }

  /**
   * Build HttpParams from object, filtering out undefined/null values
   */
  protected buildParams(params: Record<string, string | number | boolean | undefined | null>): HttpParams {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        httpParams = httpParams.set(key, value.toString());
      }
    });
    return httpParams;
  }

  protected buildUrl(...segments: string[]): string {
    return `${this.apiUrl}/${segments.join('/')}`;
  }
}
