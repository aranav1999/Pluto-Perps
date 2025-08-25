/**
 * Shared price formatting utilities
 */

/**
 * Format price with subscript notation for small values (like TokenDetailsSheet)
 * This handles tokens like Bonk that have many leading zeros
 * 
 * @param price - The price to format
 * @returns Formatted price string with subscript notation for small values
 */
export function formatPriceWithSubscript(price: number): string {
    if (!price || price <= 0) return '$0.00';
    
    if (price >= 0.01) {
        return `$${price.toLocaleString('en-US', { 
            minimumFractionDigits: 2, 
            maximumFractionDigits: price > 1 ? 2 : 4
        })}`;
    }
    
    if (price > 0 && price < 0.01) {
        const str = price.toString();
        const match = str.match(/^0\.0*(\d+)/);
        if (match) {
            const decimalPart = str.split('.')[1];
            if (!decimalPart) return `$${price.toFixed(6)}`;
            const leadingZeros = decimalPart.match(/^0*/)?.[0]?.length || 0;
            const significantDigits = match[1];
            
            const subscriptMap: { [key: string]: string } = {
                '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
                '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉'
            };
            
            if (leadingZeros > 2) {
                const subscriptZeros = leadingZeros.toString().split('').map(d => subscriptMap[d]).join('');
                const displayDigits = significantDigits.substring(0, 4); // Show up to 4 significant digits
                return `$0.0${subscriptZeros}${displayDigits}`;
            }
        }
    }
    
    return `$${price.toFixed(6)}`;
}

/**
 * Simple price formatting without subscript (fallback for basic usage)
 * 
 * @param price - The price to format
 * @returns Formatted price string
 */
export function formatPriceSimple(price: number): string {
    if (!price || price <= 0) return '$0.00';
    if (price < 1) return `$${price.toFixed(4)}`;
    if (price < 100) return `$${price.toFixed(2)}`;
    return `$${Math.round(price).toLocaleString()}`;
}