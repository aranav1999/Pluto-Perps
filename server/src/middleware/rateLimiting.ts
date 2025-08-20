import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';

/**
 * Rate limiter for authentication endpoints
 * More restrictive to prevent brute force attacks
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 authentication attempts per window
  message: {
    success: false,
    error: 'Too many authentication attempts. Please try again later.',
    code: 'AUTH_RATE_LIMIT',
    retryAfter: 15 * 60 // 15 minutes in seconds
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => {
    // Rate limit by IP address
    return req.ip || req.connection.remoteAddress || 'unknown';
  },
  handler: (req: Request, res: Response) => {
    console.warn(`[AuthRateLimit] Too many auth attempts from IP: ${req.ip}`);
    res.status(429).json({
      success: false,
      error: 'Too many authentication attempts. Please try again later.',
      code: 'AUTH_RATE_LIMIT',
      retryAfter: 15 * 60
    });
  }
});

/**
 * General API rate limiter
 * Applied to all authenticated endpoints
 */
export const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100, // 100 requests per minute per user
  message: {
    success: false,
    error: 'API rate limit exceeded. Please slow down your requests.',
    code: 'API_RATE_LIMIT'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => {
    // Rate limit by authenticated user if available, otherwise by IP
    if (req.user && req.user.walletAddress) {
      return `user:${req.user.walletAddress}`;
    }
    return `ip:${req.ip || req.connection.remoteAddress || 'unknown'}`;
  },
  handler: (req: Request, res: Response) => {
    const identifier = req.user?.walletAddress 
      ? `user ${req.user.walletAddress.substring(0, 8)}...`
      : `IP ${req.ip}`;
    
    console.warn(`[APIRateLimit] Rate limit exceeded for ${identifier}`);
    res.status(429).json({
      success: false,
      error: 'API rate limit exceeded. Please slow down your requests.',
      code: 'API_RATE_LIMIT'
    });
  }
});

/**
 * Strict rate limiter for sensitive operations
 * Used for account modifications, financial operations, etc.
 */
export const strictLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 5, // 5 sensitive operations per 5 minutes
  message: {
    success: false,
    error: 'Sensitive operation rate limit exceeded. Please wait before trying again.',
    code: 'SENSITIVE_RATE_LIMIT'
  },
  keyGenerator: (req: Request) => {
    // Always rate limit by user for sensitive operations
    if (req.user && req.user.walletAddress) {
      return `sensitive:${req.user.walletAddress}`;
    }
    // Fallback to IP if no user (shouldn't happen with proper auth)
    return `sensitive:${req.ip || 'unknown'}`;
  },
  handler: (req: Request, res: Response) => {
    console.warn(`[SensitiveRateLimit] Sensitive operation rate limit exceeded for user: ${req.user?.walletAddress?.substring(0, 8) || 'unknown'}...`);
    res.status(429).json({
      success: false,
      error: 'Sensitive operation rate limit exceeded. Please wait before trying again.',
      code: 'SENSITIVE_RATE_LIMIT',
      retryAfter: 5 * 60
    });
  }
});

/**
 * External API rate limiter
 * Protects against excessive usage of external APIs that cost money
 */
export const externalApiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 20, // 20 external API calls per minute per user
  message: {
    success: false,
    error: 'External API usage limit exceeded. Please reduce your request frequency.',
    code: 'EXTERNAL_API_LIMIT'
  },
  keyGenerator: (req: Request) => {
    if (req.user && req.user.walletAddress) {
      return `external:${req.user.walletAddress}`;
    }
    return `external:${req.ip || 'unknown'}`;
  },
  handler: (req: Request, res: Response) => {
    console.warn(`[ExternalAPILimit] External API limit exceeded for user: ${req.user?.walletAddress?.substring(0, 8) || 'unknown'}...`);
    res.status(429).json({
      success: false,
      error: 'External API usage limit exceeded. Please reduce your request frequency.',
      code: 'EXTERNAL_API_LIMIT'
    });
  }
});

/**
 * WebSocket connection rate limiter
 */
export const wsConnectionLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 10, // 10 WebSocket connections per minute
  message: 'WebSocket connection limit exceeded',
  keyGenerator: (req: Request) => {
    if (req.user && req.user.walletAddress) {
      return `ws:${req.user.walletAddress}`;
    }
    return `ws:${req.ip || 'unknown'}`;
  }
});

/**
 * Development rate limiter - more permissive for testing
 */
export const devLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 1000, // Much higher limit for development
  message: {
    success: false,
    error: 'Development rate limit exceeded (this should rarely happen)',
    code: 'DEV_RATE_LIMIT'
  }
});

/**
 * Get appropriate rate limiter based on environment
 */
export const getApiLimiter = () => {
  return process.env.NODE_ENV === 'development' ? devLimiter : apiLimiter;
};