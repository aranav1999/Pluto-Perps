import { TokenSecurity } from '../types/tokenDetails.types';

export function formatPrice(price: number): string {
    return price < 0.01 ? price.toFixed(8) : price.toFixed(2);
}

export function formatPriceChange(change?: number): string {
    if (change === null || change === undefined) return 'N/A';
    return `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`;
}

export function formatDollarChange(price: number, change?: number): string {
    if (change === null || change === undefined) return 'N/A';
    const dollarChange = (price * change) / 100;
    const absValue = Math.abs(dollarChange);
    
    // For values >= 0.01, show up to 4 decimal places
    if (absValue >= 0.01) {
        return `${dollarChange >= 0 ? '+' : ''}$${absValue.toLocaleString('en-US', { 
            minimumFractionDigits: 2, 
            maximumFractionDigits: 4 
        })}`;
    }
    
    // For very small values, use subscript notation
    if (absValue > 0 && absValue < 0.01) {
        const str = absValue.toString();
        const match = str.match(/^0\.0*(\d+)/);
        if (match) {
            const leadingZeros = str.split('.')[1].match(/^0*/)[0].length;
            const significantDigits = match[1];
            
            // Get subscript numbers
            const subscriptMap: { [key: string]: string } = {
                '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
                '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉'
            };
            
            if (leadingZeros > 2) {
                const subscriptZeros = leadingZeros.toString().split('').map(d => subscriptMap[d]).join('');
                const firstTwoDigits = significantDigits.substring(0, 2);
                return `${dollarChange >= 0 ? '+' : ''}$0.0${subscriptZeros}${firstTwoDigits}`;
            }
        }
    }
    
    // Fallback for edge cases
    return `${dollarChange >= 0 ? '+' : ''}$${absValue.toFixed(6)}`;
}

export function formatNumber(num?: number): string {
    if (num === undefined || num === null) return 'N/A';
    
    if (num < 1000) return num.toFixed(2);
    
    const prefixes = ['', 'K', 'M', 'B', 'T'];
    const exponent = Math.min(Math.floor(Math.log10(num) / 3), prefixes.length - 1);
    
    return (num / Math.pow(1000, exponent)).toFixed(2) + prefixes[exponent];
}

export function formatTopHolders(tokenSecurity: TokenSecurity | null): string {
    if (!tokenSecurity?.top_holders || tokenSecurity.top_holders.length === 0) return 'N/A';

    const total = tokenSecurity.top_holders.reduce((sum, holder) => sum + (holder?.ownership || 0), 0);
    return `${total.toFixed(2)}%`;
}

export function getGraphData(values: number[]): number[] {
    if (!values.length) return [];

    // If all values are the same, create slight variations for visualization
    const allSame = values.every(v => v === values[0]);
    if (allSame) {
        return values.map((v, i) => v * (1 + (Math.sin(i * 0.1) * 0.001)));
    }

    // Return actual values if they're different
    return values;
}

/**
 * Format real-time volume data with appropriate fallback
 */
export function formatRealtimeVolume(realtimeVolume?: number, fallbackVolume?: number): string {
    const volume = realtimeVolume || fallbackVolume;
    return volume ? formatNumber(volume) : 'N/A';
}

/**
 * Format authority status for real-time display
 */
export function formatAuthorityStatus(authority: string | null): string {
    return authority ? 'Active' : 'Renounced';
}

/**
 * Get authority risk level based on status
 */
export function getAuthorityRiskLevel(mintAuthority: string | null, freezeAuthority: string | null): 'low' | 'medium' | 'high' {
    if (!mintAuthority && !freezeAuthority) {
        return 'low'; // Both authorities renounced - lowest risk
    } else if (mintAuthority && freezeAuthority) {
        return 'high'; // Both authorities active - highest risk
    } else {
        return 'medium'; // One authority active - medium risk
    }
}

/**
 * Check if real-time data is fresh (within last 5 minutes)
 */
export function isRealtimeDataFresh(lastUpdate: number | null): boolean {
    if (!lastUpdate) return false;
    const FIVE_MINUTES = 5 * 60 * 1000;
    return Date.now() - lastUpdate < FIVE_MINUTES;
}

/**
 * Enhanced data point interface for chart data
 */
export interface ChartDataPoint {
    value: number;
    timestamp: number;
    isLive?: boolean;
}

/**
 * Merge historical price data with real-time WebSocket updates
 * This function intelligently combines historical data with live updates while maintaining chart performance
 */
export function mergeHistoricalWithLiveData(
    historicalData: { unixTime: number; value: number }[],
    livePrice?: number,
    liveTimestamp?: number,
    maxDataPoints: number = 100
): ChartDataPoint[] {
    if (!historicalData || historicalData.length === 0) {
        // If no historical data but we have live data, create minimal chart
        if (livePrice && liveTimestamp) {
            const now = Date.now();
            const tenMinutesAgo = now - (10 * 60 * 1000);
            return [
                { value: livePrice, timestamp: tenMinutesAgo, isLive: false },
                { value: livePrice, timestamp: now, isLive: true }
            ];
        }
        return [];
    }

    // Convert historical data to ChartDataPoint format
    let chartData: ChartDataPoint[] = historicalData.map(item => ({
        value: item.value,
        timestamp: item.unixTime * 1000, // Convert to milliseconds
        isLive: false
    }));

    // If we have live data and it's reasonably fresh
    if (livePrice && liveTimestamp && isRealtimeDataFresh(liveTimestamp)) {
        const liveTimestampMs = liveTimestamp;
        const lastHistoricalTimestamp = chartData[chartData.length - 1]?.timestamp || 0;
        
        // Only add live data if it's newer than the last historical point
        if (liveTimestampMs > lastHistoricalTimestamp) {
            // Calculate if we should replace the last point or add a new one
            const timeDifference = liveTimestampMs - lastHistoricalTimestamp;
            const REPLACE_THRESHOLD = 5 * 60 * 1000; // 5 minutes
            
            if (timeDifference < REPLACE_THRESHOLD && chartData.length > 0) {
                // Replace the last historical point with live data for smooth transition
                chartData[chartData.length - 1] = {
                    value: livePrice,
                    timestamp: liveTimestampMs,
                    isLive: true
                };
            } else {
                // Add new live data point
                chartData.push({
                    value: livePrice,
                    timestamp: liveTimestampMs,
                    isLive: true
                });
            }
        }
    }

    // Sort by timestamp to ensure chronological order
    chartData.sort((a, b) => a.timestamp - b.timestamp);

    // Limit data points to prevent performance issues
    if (chartData.length > maxDataPoints) {
        const startIndex = chartData.length - maxDataPoints;
        chartData = chartData.slice(startIndex);
    }

    return chartData;
}

/**
 * Extract just the values from ChartDataPoint array for LineGraph compatibility
 */
export function extractChartValues(chartData: ChartDataPoint[]): number[] {
    return chartData.map(point => point.value);
}

/**
 * Extract timestamps from ChartDataPoint array
 */
export function extractChartTimestamps(chartData: ChartDataPoint[]): number[] {
    return chartData.map(point => point.timestamp);
}

/**
 * Throttle function to limit how often live updates are processed
 */
export function createUpdateThrottle(delay: number = 2000) {
    let lastUpdate = 0;
    let timeoutId: NodeJS.Timeout | null = null;
    
    return (callback: () => void) => {
        const now = Date.now();
        const timeSinceLastUpdate = now - lastUpdate;
        
        if (timeSinceLastUpdate >= delay) {
            // Execute immediately if enough time has passed
            lastUpdate = now;
            callback();
        } else {
            // Schedule for later if too frequent
            if (timeoutId) {
                clearTimeout(timeoutId);
            }
            
            timeoutId = setTimeout(() => {
                lastUpdate = Date.now();
                callback();
                timeoutId = null;
            }, delay - timeSinceLastUpdate);
        }
    };
}

/**
 * Check if live price update is significant enough to warrant a chart update
 */
export function isSignificantPriceChange(
    currentPrice: number,
    newPrice: number,
    threshold: number = 0.001 // 0.1% change threshold
): boolean {
    if (currentPrice === 0) return true; // First price update
    
    const percentageChange = Math.abs((newPrice - currentPrice) / currentPrice);
    return percentageChange >= threshold;
} 