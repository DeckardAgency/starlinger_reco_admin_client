import { Component, ChangeDetectionStrategy, Input, Output, EventEmitter, signal, effect, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ColumnDefinition } from './column-selector.model';

export type { ColumnDefinition } from './column-selector.model';

@Component({
    selector: 'app-column-selector',
    standalone: true,
    imports: [CommonModule],
    templateUrl: './column-selector.component.html',
    styleUrls: ['./column-selector.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ColumnSelectorComponent {
    @Input() columns: ColumnDefinition[] = [];
    @Output() columnsChange = new EventEmitter<ColumnDefinition[]>();

    isOpen = signal(false);

    constructor(private elementRef: ElementRef) {
        // Attach the outside-click listener only while the dropdown is open,
        // instead of a permanent document-level HostListener.
        effect((onCleanup) => {
            if (!this.isOpen()) {
                return;
            }
            const handler = (event: Event) => {
                if (!this.elementRef.nativeElement.contains(event.target)) {
                    this.isOpen.set(false);
                }
            };
            document.addEventListener('click', handler);
            onCleanup(() => document.removeEventListener('click', handler));
        });
    }

    toggleDropdown(event: Event): void {
        event.stopPropagation();
        this.isOpen.update(value => !value);
    }

    toggleColumn(column: ColumnDefinition): void {
        if (column.locked) return;

        const updatedColumns = this.columns.map(col => {
            if (col.key === column.key) {
                return { ...col, visible: !col.visible };
            }
            return col;
        });

        this.columns = updatedColumns;
        this.columnsChange.emit(updatedColumns);
    }

    selectAll(): void {
        const updatedColumns = this.columns.map(col => ({
            ...col,
            visible: true
        }));

        this.columns = updatedColumns;
        this.columnsChange.emit(updatedColumns);
    }

    deselectAll(): void {
        const updatedColumns = this.columns.map(col => ({
            ...col,
            visible: col.locked ? true : false
        }));

        this.columns = updatedColumns;
        this.columnsChange.emit(updatedColumns);
    }

    get visibleCount(): number {
        return this.columns.filter(col => col.visible).length;
    }

    get totalCount(): number {
        return this.columns.length;
    }
}
