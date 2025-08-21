import { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';

interface AuditLogEntry {
  timestamp: string;
  userId?: string;
  walletAddress?: string;
  provider?: string;
  action: string;
  endpoint: string;
  method: string;
  ip: string;
  userAgent: string;
  success: boolean;
  statusCode?: number;
  errorMessage?: string;
  requestId: string;
  sessionId?: string;
}

class AuditLogger {
  private logDir: string;
  private logFile: string;

  constructor() {
    this.logDir = path.join(process.cwd(), 'logs');
    this.logFile = path.join(this.logDir, 'audit.log');
    this.ensureLogDirectory();
  }

  private ensureLogDirectory() {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  private generateRequestId(): string {
    return Math.random().toString(36).substring(2) + Date.now().toString(36);
  }

  public logAuthentication(
    walletAddress: string,
    provider: string,
    success: boolean,
    ip: string,
    userAgent: string,
    errorMessage?: string
  ) {
    const entry: AuditLogEntry = {
      timestamp: new Date().toISOString(),
      walletAddress,
      provider,
      action: 'AUTHENTICATION',
      endpoint: '/api/auth/authenticate',
      method: 'POST',
      ip,
      userAgent,
      success,
      errorMessage,
      requestId: this.generateRequestId()
    };

    this.writeLog(entry);
  }

  public logApiAccess(req: Request, res: Response, action: string) {
    const entry: AuditLogEntry = {
      timestamp: new Date().toISOString(),
      userId: req.user?.walletAddress,
      walletAddress: req.user?.walletAddress,
      provider: req.user?.provider,
      action,
      endpoint: req.originalUrl,
      method: req.method,
      ip: req.ip || req.connection.remoteAddress || 'unknown',
      userAgent: req.get('User-Agent') || 'unknown',
      success: res.statusCode < 400,
      statusCode: res.statusCode,
      requestId: this.generateRequestId(),
      sessionId: req.user?.sessionId
    };

    this.writeLog(entry);
  }

  public logSensitiveOperation(
    req: Request,
    operation: string,
    success: boolean,
    details?: any
  ) {
    const entry: AuditLogEntry = {
      timestamp: new Date().toISOString(),
      userId: req.user?.walletAddress,
      walletAddress: req.user?.walletAddress,
      provider: req.user?.provider,
      action: `SENSITIVE_${operation}`,
      endpoint: req.originalUrl,
      method: req.method,
      ip: req.ip || req.connection.remoteAddress || 'unknown',
      userAgent: req.get('User-Agent') || 'unknown',
      success,
      requestId: this.generateRequestId(),
      sessionId: req.user?.sessionId,
      ...(details && { details: JSON.stringify(details) })
    };

    this.writeLog(entry);
  }

  public logSecurityEvent(
    eventType: 'RATE_LIMIT' | 'INVALID_TOKEN' | 'PERMISSION_DENIED' | 'SUSPICIOUS_ACTIVITY',
    req: Request,
    details?: string
  ) {
    const entry: AuditLogEntry = {
      timestamp: new Date().toISOString(),
      userId: req.user?.walletAddress,
      walletAddress: req.user?.walletAddress,
      provider: req.user?.provider,
      action: `SECURITY_${eventType}`,
      endpoint: req.originalUrl,
      method: req.method,
      ip: req.ip || req.connection.remoteAddress || 'unknown',
      userAgent: req.get('User-Agent') || 'unknown',
      success: false,
      errorMessage: details,
      requestId: this.generateRequestId(),
      sessionId: req.user?.sessionId
    };

    this.writeLog(entry);
  }

  private writeLog(entry: AuditLogEntry) {
    const logLine = JSON.stringify(entry) + '\n';
    
    try {
      fs.appendFileSync(this.logFile, logLine);
      
      // Also log to console in development
      if (process.env.NODE_ENV === 'development') {
        console.log('[AuditLog]', entry);
      }
    } catch (error) {
      console.error('[AuditLogger] Failed to write audit log:', error);
    }
  }

  // Clean up old logs (called periodically)
  public cleanupOldLogs(daysToKeep: number = 30) {
    try {
      const files = fs.readdirSync(this.logDir);
      const cutoffDate = Date.now() - (daysToKeep * 24 * 60 * 60 * 1000);

      files.forEach(file => {
        const filePath = path.join(this.logDir, file);
        const stats = fs.statSync(filePath);
        
        if (stats.mtime.getTime() < cutoffDate) {
          fs.unlinkSync(filePath);
          console.log(`[AuditLogger] Cleaned up old log file: ${file}`);
        }
      });
    } catch (error) {
      console.error('[AuditLogger] Error cleaning up old logs:', error);
    }
  }
}

// Singleton instance
const auditLogger = new AuditLogger();

/**
 * Middleware to log all API requests
 */
export const auditLog = (action?: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    // Store original end function
    const originalEnd = res.end.bind(res);

    // Override end function to log after response
    res.end = ((cb?: (() => void)) => {
      // Log the API access
      auditLogger.logApiAccess(req, res, action || `${req.method}_${req.originalUrl}`);
      
      // Call original end function
      return originalEnd(cb);
    }) as any;

    next();
  };
};

/**
 * Middleware to log sensitive operations
 */
export const auditSensitive = (operation: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    // Store original json function
    const originalJson = res.json;

    res.json = function(data: any) {
      // Log the sensitive operation
      const success = res.statusCode < 400;
      auditLogger.logSensitiveOperation(req, operation, success, {
        statusCode: res.statusCode,
        responseKeys: data ? Object.keys(data) : []
      });

      // Call original json function
      return originalJson.call(this, data);
    };

    next();
  };
};

export { auditLogger };