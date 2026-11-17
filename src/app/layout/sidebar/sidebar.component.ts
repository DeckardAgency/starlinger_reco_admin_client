import { Component, ChangeDetectionStrategy, ChangeDetectorRef, signal, effect, OnInit, OnDestroy, ElementRef, HostBinding } from '@angular/core';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { SidebarService } from '@services/sidebar.service';
import { AuthService } from '@core/auth/auth.service';
import { User, USER_ROLES } from '@core/models';
import { trigger, transition, style, animate, state } from '@angular/animations';
import { filter, takeUntil } from 'rxjs/operators';
import { Subject } from 'rxjs';

import { NAV_DASHBOARD, NAV_SECTIONS, NAV_SUPPORT, NavItem, NavSectionKey, isNavItemActive } from '../navigation';

type SectionKey = NavSectionKey;

@Component({
    selector: 'app-sidebar',
    imports: [RouterModule],
    templateUrl: './sidebar.component.html',
    styleUrls: ['./sidebar.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    animations: [
        trigger('fadeInOut', [
            transition(':enter', [
                style({ opacity: 0 }),
                animate('200ms ease-in', style({ opacity: 1 }))
            ]),
            transition(':leave', [
                animate('200ms ease-out', style({ opacity: 0 }))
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
                animate('200ms ease-in-out')
            ])
        ])
    ]
})
export class SidebarComponent implements OnInit, OnDestroy {
  // Disable animations when sidebar is collapsed
  @HostBinding('@.disabled')
  get animationsDisabled(): boolean {
    return this.sidebarService.isCollapsed();
  }

  readonly dashboard = NAV_DASHBOARD;
  readonly sections = NAV_SECTIONS;
  readonly supportItems = NAV_SUPPORT;

  isUserDropdownOpen = signal<boolean>(false);
  currentUser: User | null = null;
  userFullName: string = '';
  userRole: string = '';
  private destroy$ = new Subject<void>();

  // Section expansion states - all expanded by default
  private expandedSections = signal<Set<SectionKey>>(new Set(NAV_SECTIONS.map(section => section.key)));

  constructor(
    private sidebarService: SidebarService,
    public authService: AuthService,
    private router: Router,
    private elementRef: ElementRef,
    private cdr: ChangeDetectorRef,
  ) {
    // Attach the outside-click listener only while the user dropdown is open,
    // instead of a permanent document-level HostListener.
    effect((onCleanup) => {
      if (!this.isUserDropdownOpen()) {
        return;
      }
      const handler = (event: Event) => {
        const userElement = this.elementRef.nativeElement.querySelector('.sidebar__user');
        if (userElement && !userElement.contains(event.target)) {
          this.isUserDropdownOpen.set(false);
        }
      };
      document.addEventListener('click', handler);
      onCleanup(() => document.removeEventListener('click', handler));
    });
  }

  ngOnInit(): void {
    this.authService.currentUser$
      .pipe(takeUntil(this.destroy$))
      .subscribe(user => {
        this.currentUser = user;
        this.updateUserDisplay();
        this.cdr.markForCheck();
      });

    this.currentUser = this.authService.getCurrentUser();
    this.updateUserDisplay();

    // Active-link classes are computed from router.url in the template,
    // so re-check this OnPush component after each navigation.
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntil(this.destroy$)
    ).subscribe(() => this.cdr.markForCheck());
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  toggleSection(section: SectionKey): void {
    this.expandedSections.update(sections => {
      const newSections = new Set(sections);
      if (newSections.has(section)) {
        newSections.delete(section);
      } else {
        newSections.add(section);
      }
      return newSections;
    });
  }

  isSectionExpanded(section: SectionKey): boolean {
    return this.expandedSections().has(section);
  }

  toggleUserDropdown(event: Event) {
    // Stop event propagation to prevent the document click handler from firing immediately
    event.stopPropagation();
    this.isUserDropdownOpen.update(value => !value);
  }

  updateUserDisplay(): void {
    const u = this.currentUser;
    if (!u) {
      this.userFullName = '';
      this.userRole = 'User';
      return;
    }

    // Null-safe: a partial user (e.g. after a failed /api/me or token refresh)
    // may be missing name AND email; never index into an undefined string, or
    // the crash takes down the whole sidebar/layout on every page.
    if (u.firstName && u.lastName) {
      this.userFullName = `${u.firstName} ${u.lastName}`;
    } else if (u.firstName) {
      this.userFullName = u.firstName;
    } else if (u.email) {
      this.userFullName = u.email;
    } else {
      this.userFullName = '';
    }

    if (u.roles && u.roles.length > 0) {
      const role = u.roles[1] || u.roles[0];
      // Convert ROLE_USER to User, ROLE_ADMIN to Administrator, etc.
      this.userRole = role.replace('ROLE_', '').charAt(0).toUpperCase() +
        role.replace('ROLE_', '').slice(1).toLowerCase();
    } else {
      this.userRole = 'User';
    }
  }

  get isCollapsed() {
    return this.sidebarService.isCollapsed;
  }

  toggleSidebar(): void {
    this.sidebarService.toggleSidebar();
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  isRouteActive(item: NavItem): boolean {
    return isNavItemActive(this.router.url, item);
  }

  get isAdmin(): boolean {
    return this.authService.hasRole(USER_ROLES.ADMIN);
  }
}
