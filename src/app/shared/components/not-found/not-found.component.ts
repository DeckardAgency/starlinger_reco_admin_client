import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IconComponent } from '@app/ui-kit/atoms/icon/icon.component';
import { AuthService } from '@core/auth/auth.service';
import { USER_ROLES } from '@core/models';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [IconComponent],
  templateUrl: './not-found.component.html',
  styleUrls: ['./not-found.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NotFoundComponent {
  private router = inject(Router);
  private authService = inject(AuthService);

  goToDashboard(): void {
    // The admin area is the only one in this app; anyone else goes back to the login page
    if (this.authService.hasRole(USER_ROLES.ADMIN)) {
      this.router.navigate(['/admin/dashboard']);
    } else {
      this.router.navigate(['/login']);
    }
  }
}
