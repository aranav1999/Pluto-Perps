/**
 * Environment-based logging utility
 * Provides different log levels for development vs production
 */

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

interface LogConfig {
  isDevelopment: boolean;
  enabledLevels: LogLevel[];
  componentFilters?: string[];
}

class Logger {
  private config: LogConfig;

  constructor(config: LogConfig) {
    this.config = config;
  }

  private shouldLog(level: LogLevel, component?: string): boolean {
    // Always log errors
    if (level === 'ERROR') return true;
    
    // In production, only log INFO and above
    if (!this.config.isDevelopment && level === 'DEBUG') return false;
    
    // Check if level is enabled
    if (!this.config.enabledLevels.includes(level)) return false;
    
    // Check component filter
    if (this.config.componentFilters && component) {
      return this.config.componentFilters.some(filter => component.includes(filter));
    }
    
    return true;
  }

  debug(message: string, component?: string, data?: any): void {
    if (this.shouldLog('DEBUG', component)) {
      console.log(`🔍 [${component || 'DEBUG'}] ${message}`, data || '');
    }
  }

  info(message: string, component?: string, data?: any): void {
    if (this.shouldLog('INFO', component)) {
      console.log(`ℹ️ [${component || 'INFO'}] ${message}`, data || '');
    }
  }

  warn(message: string, component?: string, data?: any): void {
    if (this.shouldLog('WARN', component)) {
      console.warn(`⚠️ [${component || 'WARN'}] ${message}`, data || '');
    }
  }

  error(message: string, component?: string, data?: any): void {
    if (this.shouldLog('ERROR', component)) {
      console.error(`❌ [${component || 'ERROR'}] ${message}`, data || '');
    }
  }

  // Performance logging
  performance<T>(label: string, fn: () => T, component?: string): T {
    if (!this.config.isDevelopment) {
      return fn(); // Skip performance tracking in production
    }

    const start = performance.now();
    const result = fn();
    const duration = performance.now() - start;
    
    if (duration > 10) { // Only log if operation takes > 10ms
      this.debug(`⏱️ ${label}: ${duration.toFixed(2)}ms`, component);
    }
    
    return result;
  }

  // Batch logging to reduce console spam
  private logBatch: Array<{ level: LogLevel; message: string; component?: string; data?: any; timestamp: number }> = [];
  private batchTimeout: NodeJS.Timeout | null = null;

  batchLog(level: LogLevel, message: string, component?: string, data?: any): void {
    this.logBatch.push({
      level,
      message,
      component,
      data,
      timestamp: Date.now()
    });

    if (this.batchTimeout) {
      clearTimeout(this.batchTimeout);
    }

    this.batchTimeout = setTimeout(() => {
      this.flushBatch();
    }, 100); // Batch logs for 100ms
  }

  private flushBatch(): void {
    if (this.logBatch.length === 0) return;

    // Group similar messages
    const grouped = this.logBatch.reduce((acc, log) => {
      const key = `${log.level}-${log.component}-${log.message}`;
      if (!acc[key]) {
        acc[key] = { ...log, count: 1 };
      } else {
        acc[key].count++;
      }
      return acc;
    }, {} as Record<string, any>);

    // Log grouped messages
    Object.values(grouped).forEach((log: any) => {
      const suffix = log.count > 1 ? ` (×${log.count})` : '';
      switch (log.level) {
        case 'DEBUG':
          this.debug(`${log.message}${suffix}`, log.component, log.data);
          break;
        case 'INFO':
          this.info(`${log.message}${suffix}`, log.component, log.data);
          break;
        case 'WARN':
          this.warn(`${log.message}${suffix}`, log.component, log.data);
          break;
        case 'ERROR':
          this.error(`${log.message}${suffix}`, log.component, log.data);
          break;
      }
    });

    this.logBatch = [];
    this.batchTimeout = null;
  }
}

// Create logger instances
const isDevelopment = __DEV__ || process.env.NODE_ENV === 'development';

// Default logger for general use
export const logger = new Logger({
  isDevelopment,
  enabledLevels: isDevelopment 
    ? ['DEBUG', 'INFO', 'WARN', 'ERROR'] 
    : ['INFO', 'WARN', 'ERROR'],
});

// WebSocket-specific logger with reduced verbosity
export const wsLogger = new Logger({
  isDevelopment,
  enabledLevels: isDevelopment 
    ? ['INFO', 'WARN', 'ERROR'] // Skip DEBUG for WebSocket in dev
    : ['WARN', 'ERROR'], // Only warnings and errors in production
  componentFilters: ['WebSocket', 'UnifiedWS', 'SearchWS']
});

// Position polling logger
export const pollingLogger = new Logger({
  isDevelopment,
  enabledLevels: isDevelopment 
    ? ['INFO', 'WARN', 'ERROR'] // Skip DEBUG for polling in dev
    : ['ERROR'], // Only errors in production
  componentFilters: ['PositionPolling', 'PerpsPolling']
});

// Create component-specific loggers
export const createComponentLogger = (componentName: string, debugEnabled: boolean = false) => {
  return new Logger({
    isDevelopment,
    enabledLevels: debugEnabled && isDevelopment
      ? ['DEBUG', 'INFO', 'WARN', 'ERROR']
      : ['INFO', 'WARN', 'ERROR'],
    componentFilters: [componentName]
  });
};
