import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, throwError, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { User } from '@core/models';
import { environment } from '@env/environment';
import { LoggerService, ScopedLogger } from '@services/logger.service';

/**
 * Cookie-based authentication.
 *
 * The access and refresh JWTs are issued by the backend as HttpOnly cookies and are not
 * readable from JavaScript. This service never stores tokens: it authenticates by calling
 * /api/login_check (which sets the cookies) and loads the current user from /api/me.
 * Every HTTP request is sent with credentials (see AuthInterceptor).
 *
 * A non-sensitive copy of the user profile is cached in localStorage so guards can decide
 * synchronously on reload; it is re-validated against /api/me on startup. The cache is not
 * a credential: the server enforces authorization from the cookie.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private loginUrl = `${environment.apiBaseUrl}/api/login_check`;
  private meUrl = `${environment.apiBaseUrl}/api/me`;
  private logoutUrl = `${environment.apiBaseUrl}/api/token/refresh/logout`;
  private forgotPasswordUrl = `${environment.apiBaseUrl}/api/auth/forgot-password`;
  private userKey = 'currentUser';

  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$: Observable<User | null> = this.currentUserSubject.asObservable();

  private isAuthenticatedSubject = new BehaviorSubject<boolean>(false);
  public isAuthenticated$ = this.isAuthenticatedSubject.asObservable();

  private logger!: ScopedLogger;

  constructor(
    private http: HttpClient,
    private loggerService: LoggerService
  ) {
    this.logger = this.loggerService.createLogger('AuthService');
    this.restoreSession();
  }

  /**
   * POSTs the credentials (the backend sets HttpOnly auth cookies and returns an empty
   * body), then loads the current user from /api/me.
   */
  login(username: string, password: string): Observable<boolean> {
    return this.http
      .post(this.loginUrl, { username, password }, { withCredentials: true })
      .pipe(
        switchMap(() => this.fetchMe()),
        map(user => {
          if (!user) {
            throw new Error('Could not load your profile. Please try again.');
          }
          if (user.client?.isArchived) {
            // Do not keep an authenticated session for an archived client.
            this.doServerLogout();
            throw new Error('Your company account has been archived. Please contact support for assistance.');
          }
          this.setUser(user);
          return true;
        }),
        catchError(error => {
          this.logger.error('Login error', error);
          return throwError(() => error);
        })
      );
  }

  /**
   * Request a password-reset email. POSTs the email to the public, enumeration-safe
   * endpoint (the backend always responds with success, regardless of whether the
   * address exists). Callers should show a generic confirmation on 2xx.
   */
  forgotPassword(email: string): Observable<void> {
    return this.http
      .post<void>(this.forgotPasswordUrl, { email }, { withCredentials: true })
      .pipe(
        catchError(error => {
          this.logger.error('Forgot-password request failed', error);
          return throwError(() => error);
        })
      );
  }

  logout(): void {
    this.doServerLogout();
    this.clearUser();
  }

  private doServerLogout(): void {
    this.http.post(this.logoutUrl, {}, { withCredentials: true }).subscribe({
      error: err => this.logger.warn('Server logout failed (cookies may already be cleared)', err)
    });
  }

  isAuthenticated(): boolean {
    return this.isAuthenticatedSubject.value;
  }

  getCurrentUser(): User | null {
    return this.currentUserSubject.value;
  }

  hasRole(role: string): boolean {
    const user = this.getCurrentUser();
    return !!user?.roles && user.roles.includes(role);
  }

  /**
   * Fetch the authenticated user from /api/me (auth travels via the HttpOnly cookie).
   * Returns null if not authenticated / on error.
   */
  private fetchMe(): Observable<User | null> {
    return this.http.get<any>(this.meUrl, { withCredentials: true }).pipe(
      map(res => this.mapMeResponse(res)),
      catchError(() => of(null))
    );
  }

  private mapMeResponse(res: any): User {
    return {
      id: res.id ?? 0,
      username: res.username || res.email,
      email: res.email,
      firstName: res.firstName || '',
      lastName: res.lastName || '',
      roles: res.roles || [],
      client: res.client
        ? {
            id: res.client.id,
            name: res.client.name,
            code: res.client.code,
            isActive: res.client.isActive,
            isArchived: res.client.isArchived
          }
        : undefined
    } as User;
  }

  /**
   * On startup: hydrate synchronously from the cached profile (so guards work on reload),
   * then validate against /api/me. If the cookie is gone/expired, clear the session.
   */
  private restoreSession(): void {
    const cached = this.readCachedUser();
    if (cached) {
      this.currentUserSubject.next(cached);
      this.isAuthenticatedSubject.next(true);
    }

    // Defer the /api/me validation to a microtask: making an HTTP call *during* this
    // service's construction would pull in the auth interceptor while this service is
    // still being built, causing a circular DI dependency (NG0200). By the time the
    // microtask runs, construction is complete and HttpClient can be used safely.
    Promise.resolve().then(() => this.validateSession());
  }

  private validateSession(): void {
    this.fetchMe().subscribe(user => {
      if (user) {
        if (user.client?.isArchived) {
          this.logout();
          return;
        }
        this.setUser(user);
      } else {
        this.clearUser();
      }
    });
  }

  private setUser(user: User): void {
    this.cacheUser(user);
    this.currentUserSubject.next(user);
    this.isAuthenticatedSubject.next(true);
  }

  private clearUser(): void {
    this.removeCachedUser();
    this.currentUserSubject.next(null);
    this.isAuthenticatedSubject.next(false);
  }

  // ---- Non-sensitive profile cache (localStorage) -------------------------------------

  private readCachedUser(): User | null {
    try {
      const raw = this.storageGet(this.userKey);
      if (raw && raw !== 'undefined' && raw !== 'null') {
        return JSON.parse(raw) as User;
      }
    } catch (error) {
      this.logger.warn('Could not read cached user', error);
    }
    return null;
  }

  private cacheUser(user: User): void {
    try {
      this.storageSet(this.userKey, JSON.stringify(user));
    } catch (error) {
      this.logger.warn('Could not cache user', error);
    }
  }

  private removeCachedUser(): void {
    this.storageRemove(this.userKey);
  }

  private isLocalStorageAvailable(): boolean {
    try {
      const testKey = '__test__';
      localStorage.setItem(testKey, testKey);
      localStorage.removeItem(testKey);
      return true;
    } catch (e) {
      return false;
    }
  }

  private storageGet(key: string): string | null {
    return this.isLocalStorageAvailable() ? localStorage.getItem(key) : null;
  }

  private storageSet(key: string, value: string): void {
    if (this.isLocalStorageAvailable()) {
      localStorage.setItem(key, value);
    }
  }

  private storageRemove(key: string): void {
    if (this.isLocalStorageAvailable()) {
      localStorage.removeItem(key);
    }
  }

  isClientArchived(): boolean {
    return !!this.getCurrentUser()?.client?.isArchived;
  }
}
