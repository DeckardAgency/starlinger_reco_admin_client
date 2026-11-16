import { Component, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SearchComponent, SearchSuggestion } from '@app/ui-kit/molecules/search/search.component';
import { MobileMenuService } from '@services/mobile-menu.service';

@Component({
    selector: 'app-top-bar',
    imports: [CommonModule, SearchComponent],
    templateUrl: './top-bar.component.html',
    styleUrls: ['./top-bar.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class TopBarComponent {
    showMobileSearch = false;
    searchSuggestions: SearchSuggestion[] = [];
    searchLoading = false;

    constructor(
        private mobileMenuService: MobileMenuService,
        private cdr: ChangeDetectorRef
    ) {}

    openMobileSearch(): void {
        this.showMobileSearch = !this.showMobileSearch;
    }

    toggleMobileMenu(): void {
        this.mobileMenuService.toggle();
    }

    onSearch(query: string): void {
        this.searchLoading = true;
        // Admin search - search across admin resources
        setTimeout(() => {
            this.searchSuggestions = [
                { id: '1', label: 'Search Products', description: 'Find products', type: 'Products' },
                { id: '2', label: 'Search Orders', description: 'Find orders', type: 'Orders' },
                { id: '3', label: 'Search Users', description: 'Find users', type: 'Users' },
            ].filter(s => s.label.toLowerCase().includes(query.toLowerCase()));
            this.searchLoading = false;
            this.cdr.markForCheck();
        }, 300);
    }
}
