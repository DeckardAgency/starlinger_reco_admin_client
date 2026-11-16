# Column selector

`<app-column-selector>` is the dropdown on the list pages that lets a user show or hide
table columns. The choice is stored in `localStorage` and restored on the next visit.

## Usage

The list component owns the column state and persists it with `ColumnSettingsService`
(`src/app/core/services/column-settings.service.ts`):

```typescript
readonly COLUMN_STORAGE_KEY = 'warehouses';
columnDefs: ColumnDefinition[] = [];

private initColumns(): void {
  const defaults: ColumnDefinition[] = [
    { key: 'name', label: 'Name', visible: true, locked: true },
    { key: 'city', label: 'City', visible: true },
    { key: 'phone', label: 'Phone', visible: false },
  ];
  this.columnDefs = this.columnSettingsService.loadColumns(this.COLUMN_STORAGE_KEY, defaults);
}

onColumnsChange(columns: ColumnDefinition[]): void {
  this.columnDefs = columns;
  this.columnSettingsService.saveColumns(this.COLUMN_STORAGE_KEY, columns);
}
```

```html
<app-column-selector
  [columns]="columnDefs"
  [storageKey]="COLUMN_STORAGE_KEY"
  (columnsChange)="onColumnsChange($event)">
</app-column-selector>
```

The list then renders only the columns whose definition has `visible: true`. See
`features/warehouses/list` for a complete example.

## API

| Member | Type | Description |
|--------|------|-------------|
| `columns` (input) | `ColumnDefinition[]` | Columns offered in the dropdown. |
| `storageKey` (input) | `string` | Key that identifies the table. Use one key per list. |
| `columnsChange` (output) | `ColumnDefinition[]` | Emitted with the full list after every change. |

```typescript
interface ColumnDefinition {
  key: string;
  label: string;
  visible: boolean;
  locked?: boolean; // a locked column is always visible and cannot be unchecked
}
```

## Notes

- `ColumnSettingsService` stores a `{ [key]: visible }` map under
  `table-columns-<storageKey>`. Columns without a stored value keep their default, so
  adding a column to a list does not require clearing stored settings.
- "Select all" and "Deselect all" leave locked columns visible.
- The dropdown closes on a click outside the component.
