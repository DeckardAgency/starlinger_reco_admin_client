import { Injectable } from '@angular/core';
import { Router, UrlTree } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { LoggerService, ScopedLogger } from '@services/logger.service';

@Injectable({
  providedIn: 'root'
})
export class AuthGuard {
  private logger!: ScopedLogger;

  constructor(
    private authService: AuthService,
    private router: Router,
    private loggerService: LoggerService
  ) {
    this.logger = this.loggerService.createLogger('AuthGuard');
  }

  canActivate(): boolean | UrlTree {
    if (this.authService.isAuthenticated()) {
      if (this.authService.isClientArchived()) {
        this.logger.warn('User\'s client is archived. Logging out...');
        this.authService.logout();
        return this.router.createUrlTree(['/login'], { queryParams: { reason: 'archived' } });
      }

      return true;
    }

    // Not authenticated: send to the login page
    return this.router.createUrlTree(['/login']);
  }
}
