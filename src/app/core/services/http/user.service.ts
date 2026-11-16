import { Injectable } from '@angular/core';
import { HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { User, UserCollectionResponse } from '@core/models';
import { BaseHttpService } from './base-http.service';
import { environment } from '@env/environment';

@Injectable({
  providedIn: 'root'
})
export class UserService extends BaseHttpService {
  private usersUrl = this.buildUrl('users');

  /** Emits the user, or null when not found. */
  getUserById(id: string): Observable<User | null> {
    const url = `${this.usersUrl}/${id}`;
    return this.getWithJsonLd<User>(url).pipe(
      map(u => u ?? null)
    );
  }

  /** Lists users. `params` carries pagination, sorting, search and the hasClient / roles filters. */
  getUsers(params: Record<string, string | number | boolean> = {}): Observable<UserCollectionResponse> {
    const mergedParams = { page: 1, itemsPerPage: 30, ...params };
    const httpParams = this.buildParams(mergedParams);
    return this.getWithJsonLd<UserCollectionResponse>(this.usersUrl, httpParams);
  }

  createUser(userData: Partial<User>): Observable<User> {
    return this.postWithJsonLd<User>(this.usersUrl, userData);
  }

  /**
   * Invite a user by email instead of creating them directly: the backend emails
   * an invitation link and the user sets their own password.
   */
  inviteUser(invitation: { email: string; firstName: string; lastName: string; roles?: string[]; client?: string }): Observable<unknown> {
    return this.postWithJsonLd<unknown>(this.buildUrl('user_invitations'), invitation);
  }

  updateUser(id: string, userData: Partial<User>): Observable<User> {
    const url = `${this.usersUrl}/${id}`;
    return this.patchWithJsonLd<User>(url, userData);
  }

  deleteUser(id: string): Observable<void> {
    const url = `${this.usersUrl}/${id}`;
    return this.deleteWithJsonLd<void>(url);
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
      params = params.set('email', searchQuery);
    }

    return this.http.get(
      `${environment.apiBaseUrl}/api/users/export/excel`,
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
