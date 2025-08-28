import helmet from 'helmet';

// Security configuration for production
export const securityConfig = {
  // JWT Configuration
  jwt: {
    accessTokenExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
    refreshTokenExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
    issuer: 'pluto-wallet-server',
    audience: 'pluto-wallet-mobile',
  },
  
  // Rate Limiting Configuration
  rateLimiting: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000'), // 1 minute
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
    authWindowMs: parseInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS || '900000'), // 15 minutes
    authMaxRequests: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '10'),
    skipSuccessfulRequests: false,
    skipFailedRequests: false,
  },
  
  // CORS Configuration
  cors: {
    origin: process.env.NODE_ENV === 'production' 
      ? (process.env.CORS_ORIGIN || 'https://pluto-notification-dashboard.vercel.app,http://localhost:3000').split(',').filter(Boolean)
      : ['http://localhost:3000', 'https://pluto-notification-dashboard.vercel.app', '*'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: [
      'Content-Type', 
      'Authorization', 
      'X-Forwarded-Proto', 
      'X-Requested-With', 
      'Accept',
      'Origin',
      'User-Agent'
    ],
    credentials: process.env.CORS_CREDENTIALS === 'true',
    maxAge: 86400, // 24 hours
  },
  
  // Security Headers Configuration
  helmet: {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'"],
        frameSrc: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false, // Disable for API server
    hsts: {
      maxAge: 31536000, // 1 year
      includeSubDomains: true,
      preload: true,
    },
    noSniff: true,
    frameguard: { action: 'deny' as const },
    xssFilter: true,
  },
  
  // Audit Logging Configuration
  audit: {
    enabled: process.env.AUDIT_LOG_ENABLED !== 'false',
    retentionDays: parseInt(process.env.AUDIT_LOG_RETENTION_DAYS || '30'),
    logSensitiveData: false,
    logLevel: process.env.NODE_ENV === 'development' ? 'debug' : 'info',
  },
  
  // Authentication Configuration
  auth: {
    maxLoginAttempts: 5,
    lockoutDurationMs: 15 * 60 * 1000, // 15 minutes
    sessionTimeoutMs: 24 * 60 * 60 * 1000, // 24 hours
    requireSignature: true,
    nonceValidityMs: 5 * 60 * 1000, // 5 minutes
  },
  
  // Development Configuration
  development: {
    bypassAuth: process.env.DEV_BYPASS_AUTH === 'true' && process.env.NODE_ENV !== 'production',
    debugMode: process.env.DEBUG_MODE === 'true',
    verboseLogging: process.env.NODE_ENV === 'development',
  },
};

// Validate security configuration
export function validateSecurityConfig(): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  // Check JWT secrets
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    errors.push('JWT_SECRET must be at least 32 characters long');
  }
  
  if (!process.env.JWT_REFRESH_SECRET || process.env.JWT_REFRESH_SECRET.length < 32) {
    errors.push('JWT_REFRESH_SECRET must be at least 32 characters long');
  }
  
  // Check production-specific requirements
  if (process.env.NODE_ENV === 'production') {
    if (process.env.DEV_BYPASS_AUTH === 'true') {
      errors.push('DEV_BYPASS_AUTH must not be enabled in production');
    }
    
    if (!process.env.CORS_ORIGIN || process.env.CORS_ORIGIN === '*') {
      console.warn('WARNING: CORS_ORIGIN not restricted in production');
    }
    
    if (process.env.DEBUG_MODE === 'true') {
      console.warn('WARNING: DEBUG_MODE enabled in production');
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

// Get helmet configuration
export function getHelmetConfig() {
  return helmet(securityConfig.helmet);
}

// Security middleware factory
export function createSecurityMiddleware() {
  const validation = validateSecurityConfig();
  
  if (!validation.valid) {
    console.error('Security configuration errors:');
    validation.errors.forEach(error => console.error(`- ${error}`));
    
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Invalid security configuration in production');
    }
  }
  
  return [
    getHelmetConfig(),
    // Add other security middleware here
  ];
}