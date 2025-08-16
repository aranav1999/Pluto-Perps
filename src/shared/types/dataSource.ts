/**
 * Shared types for real-time data source tracking across the application
 */

// Data source priority levels (higher number = higher priority)
export const DATA_SOURCE_PRIORITY = {
  CACHE: 1,
  API: 2,
  WEBSOCKET: 3,
} as const;

export type DataSource = 'websocket' | 'api' | 'cache';

export type DataQuality = 'realtime' | 'recent' | 'stale';

export interface DataSourceInfo {
  source: DataSource;
  lastUpdated: number;
  quality: DataQuality;
}

export interface RealTimeTrackable {
  dataSource?: DataSource;
  lastUpdated?: number;
  isLive?: boolean;
}

/**
 * Helper function to determine if new data should replace existing data
 * based on data source priority and timestamp
 */
export function shouldReplaceData(
  currentSource: DataSource | null,
  newSource: DataSource,
  currentTimestamp: number | null,
  newTimestamp: number,
  maxAge: number = 60000 // 1 minute default
): boolean {
  if (!currentSource) return true;
  
  const currentPriority = DATA_SOURCE_PRIORITY[currentSource.toUpperCase() as keyof typeof DATA_SOURCE_PRIORITY];
  const newPriority = DATA_SOURCE_PRIORITY[newSource.toUpperCase() as keyof typeof DATA_SOURCE_PRIORITY];
  
  // Always accept higher priority data
  if (newPriority > currentPriority) return true;
  
  // For same priority, check timestamp (accept newer data)
  if (newPriority === currentPriority && currentTimestamp) {
    return newTimestamp > currentTimestamp;
  }
  
  // For lower priority, only accept if current data is stale
  if (newPriority < currentPriority && currentTimestamp) {
    const currentAge = Date.now() - currentTimestamp;
    return currentAge > maxAge;
  }
  
  return false;
}

/**
 * Get data quality based on source and age
 */
export function getDataQuality(
  source: DataSource,
  lastUpdated: number,
  now: number = Date.now()
): DataQuality {
  const age = now - lastUpdated;
  
  if (source === 'websocket') {
    return age < 10000 ? 'realtime' : 'recent'; // 10 seconds for realtime
  }
  
  if (source === 'api') {
    return age < 30000 ? 'recent' : 'stale'; // 30 seconds for recent
  }
  
  // Cache is always considered stale unless very recent
  return age < 5000 ? 'recent' : 'stale';
}

/**
 * Format data source for display
 */
export function formatDataSource(source: DataSource): string {
  switch (source) {
    case 'websocket':
      return 'Live';
    case 'api':
      return 'API';
    case 'cache':
      return 'Cached';
    default:
      return 'Unknown';
  }
}
