import { Component, ChangeDetectionStrategy, ChangeDetectorRef, OnInit, ElementRef, HostListener, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { MobileMenuService } from '@services/mobile-menu.service';
import { User, USER_ROLES } from '@core/models';
import { trigger, transition, style, animate, state } from '@angular/animations';
import { filter } from 'rxjs/operators';
import { NAV_DASHBOARD, NAV_SECTIONS, NAV_SUPPORT, NavItem, isNavItemActive } from '../navigation';

@Component({
    selector: 'app-mobile-menu',
    standalone: true,
    imports: [RouterModule],
    templateUrl: './mobile-menu.component.html',
    styleUrls: ['./mobile-menu.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    animations: [
        trigger('slideIn', [
            transition(':enter', [
                style({ transform: 'translateX(-100%)' }),
                animate('300ms ease-in-out', style({ transform: 'translateX(0)' }))
            ]),
            transition(':leave', [
                animate('300ms ease-in-out', style({ transform: 'translateX(-100%)' }))
            ])
        ]),
        trigger('fadeIn', [
            transition(':enter', [
                style({ opacity: 0 }),
                animate('300ms ease-in', style({ opacity: 1 }))
            ]),
            transition(':leave', [
                animate('300ms ease-out', style({ opacity: 0 }))
            ])
        ]),
        trigger('expandCollapse', [
            state('void', style({
                height: '0',
                overflow: 'hidden',
                opacity: 0,
                margin: '0'
            })),
            state('*', style({
                height: '*',
                opacity: 1
            })),
            transition('void <=> *', [
                animate('300ms ease-in-out')
            ])
        ])
    ]
})
export class MobileMenuComponent implements OnInit {
    readonly dashboard = NAV_DASHBOARD;
    readonly sections = NAV_SECTIONS;
    readonly supportItems = NAV_SUPPORT;

    isUserDropdownOpen = signal<boolean>(false);
    currentUser: User | null = null;
    userFullName: string = '';
    userRole: string = '';

    private destroyRef = inject(DestroyRef);

    constructor(
        public authService: AuthService,
        private router: Router,
        private elementRef: ElementRef,
        public mobileMenuService: MobileMenuService,
        private cdr: ChangeDetectorRef
    ) {}

    ngOnInit(): void {
        this.authService.currentUser$
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(user => {
                this.currentUser = user;
                this.updateUserDisplay();
                this.cdr.markForCheck();
            });

        this.currentUser = this.authService.getCurrentUser();
        this.updateUserDisplay();

        // Close menu on navigation. Also re-check this OnPush component, since
        // active-link classes are computed from router.url in the template.
        this.router.events
            .pipe(
                filter(event => event instanceof NavigationEnd),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe(() => {
                this.mobileMenuService.close();
                this.cdr.markForCheck();
            });
    }

    @HostListener('document:click', ['$event'])
    clickOutside(event: Event) {
        const mobileMenuElement = this.elementRef.nativeElement.querySelector('.mobile-menu');
        const hamburgerButton = document.querySelector('.top-bar__hamburger');

        if (
            this.mobileMenuService.isOpen() &&
            mobileMenuElement &&
            !mobileMenuElement.contains(event.target) &&
            hamburgerButton &&
            !hamburgerButton.contains(event.target as Node)
        ) {
            this.mobileMenuService.close();
        }
    }

    get isOpen() {
        return this.mobileMenuService.isOpen;
    }

    closeMenu() {
        this.mobileMenuService.close();
    }

    toggleUserDropdown(event: Event) {
        event.stopPropagation();
        this.isUserDropdownOpen.update(value => !value);
    }

    updateUserDisplay(): void {
        if (this.currentUser) {
            if (this.currentUser.firstName && this.currentUser.lastName) {
                this.userFullName = `${this.currentUser.firstName} ${this.currentUser.lastName}`;
            } else if (this.currentUser.firstName) {
                this.userFullName = this.currentUser.firstName;
            } else if (this.currentUser.email) {
                this.userFullName = this.currentUser.email;
            } else {
                // Partial user (missing name AND email): never index undefined.
                this.userFullName = '';
            }

            if (this.currentUser.roles && this.currentUser.roles.length > 0) {
                const role = this.currentUser.roles[0];
                this.userRole = role.replace('ROLE_', '').charAt(0).toUpperCase() +
                    role.replace('ROLE_', '').slice(1).toLowerCase();
            } else {
                this.userRole = 'User';
            }
        }
    }

    logout(): void {
        this.authService.logout();
        this.router.navigate(['/login']);
        this.closeMenu();
    }

    isRouteActive(item: NavItem): boolean {
        return isNavItemActive(this.router.url, item);
    }

    get isAdmin(): boolean {
        return this.authService.hasRole(USER_ROLES.ADMIN);
    }
}
