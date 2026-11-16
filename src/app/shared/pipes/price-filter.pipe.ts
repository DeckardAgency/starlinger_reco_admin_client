import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
    name: 'priceFilter',
    standalone: true
})
export class PriceFilterPipe implements PipeTransform {
    transform(value: number | string | null | undefined): string {
        if (value == null) {
            return '0,00';
        }

        const numValue = typeof value === 'string' ? parseFloat(value) : value;

        if (isNaN(numValue)) {
            return '0,00';
        }

        const formatted = numValue.toFixed(2);

        // Replace decimal point with comma
        return formatted.replace('.', ',');
    }
}
