import { Pipe, PipeTransform} from "@angular/core";

@Pipe({
    name: 'priceFilterAdvanced',
    standalone: true
})
export class PriceFilterAdvancedPipe implements PipeTransform {
    transform(value: number | string | null | undefined): string {
        if (value == null) {
            return '0,00';
        }

        const numValue = typeof value === 'string' ? parseFloat(value) : value;

        if (isNaN(numValue)) {
            return '0,00';
        }

        const formatted = numValue.toFixed(2);

        const [integerPart, decimalPart] = formatted.split('.');

        // Add thousand separators (dots)
        const integerWithSeparators = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

        // Combine with comma as decimal separator
        return `${integerWithSeparators},${decimalPart}`;
    }
}
