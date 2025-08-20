import { Request, Response, NextFunction } from 'express';
import { AuthService, PlutoJWTPayload } from '../services/authService';


// Extend Express Request to include user
declare global {
  namespace Express {
    interface Request {
      user?: PlutoJWTPayload;
      isAuthenticated?: boolean;
    }
  }
}

/**
 * Optional authentication middleware
 * Adds user info to request if valid token is provided, but doesn't block the request
 * Used during migration phase for backward compatibility
 */
export const optionalAuth = (req: Request, _res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    const token = AuthService.extractBearerToken(authHeader);
    
    if (token) {
      const user = AuthService.verifyAccessToken(token);
      if (user) {
        req.user = user;
        req.isAuthenticated = true;
        console.log(`[OptionalAuth] Authenticated user: ${user.walletAddress.substring(0, 8)}...`);
      } else {
        console.log('[OptionalAuth] Invalid token provided, continuing without auth');
        req.isAuthenticated = false;
      }
    } else {
      req.isAuthenticated = false;
    }
    
    next();
  } catch (error) {
    console.error('[OptionalAuth] Error in optional auth middleware:', error);
    req.isAuthenticated = false;
    next();
  }
};

/**
 * Required authentication middleware
 * Blocks request if no valid token is provided
 */
export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  try {
    // Development bypass - ONLY for testing
    if (process.env.DEV_BYPASS_AUTH === 'true' && process.env.NODE_ENV !== 'production') {
      console.log('[RequireAuth] ⚠️ DEVELOPMENT BYPASS - Authentication skipped');
      req.user = {
        walletAddress: 'DEV_BYPASS_WALLET',
        provider: 'dev' as any,
        sessionId: 'dev-session',
        permissions: ['basic'],
        iss: 'pluto-wallet-server',
        aud: 'pluto-wallet-mobile', 
        sub: 'DEV_BYPASS_WALLET',
        iat: Date.now() / 1000,
        exp: (Date.now() / 1000) + (24 * 60 * 60),
        messageHash: '',
        signature: '',
        nonce: ''
      };
      req.isAuthenticated = true;
      return next();
    }

    const authHeader = req.headers.authorization;
    const token = AuthService.extractBearerToken(authHeader);
    
    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
        code: 'AUTH_TOKEN_MISSING'
      });
    }
    
    const user = AuthService.verifyAccessToken(token);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired authentication token',
        code: 'AUTH_TOKEN_INVALID'
      });
    }
    
    req.user = user;
    req.isAuthenticated = true;
    
    console.log(`[RequireAuth] Authenticated request from: ${user.walletAddress.substring(0, 8)}...`);
    next();
  } catch (error) {
    console.error('[RequireAuth] Error in auth middleware:', error);
    return res.status(500).json({
      success: false,
      error: 'Authentication error',
      code: 'AUTH_ERROR'
    });
  }
};

/**
 * Permission-based authorization middleware
 */
export const requirePermission = (permission: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
        code: 'AUTH_REQUIRED'
      });
    }
    
    if (!req.user.permissions || !req.user.permissions.includes(permission)) {
      return res.status(403).json({
        success: false,
        error: `Permission required: ${permission}`,
        code: 'PERMISSION_DENIED'
      });
    }
    
    next();
  };
};

/**
 * User ownership verification middleware
 * Ensures the authenticated user matches the userId parameter
 */
export const requireUserOwnership = (userIdParam: string = 'userId') => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
        code: 'AUTH_REQUIRED'
      });
    }
    
    // Get userId from params, body, or query
    const userId = req.params[userIdParam] || req.body[userIdParam] || req.query[userIdParam];
    
    if (!userId) {
      return res.status(400).json({
        success: false,
        error: `Missing required parameter: ${userIdParam}`,
        code: 'MISSING_USER_ID'
      });
    }
    
    if (req.user.walletAddress !== userId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You can only access your own data',
        code: 'USER_OWNERSHIP_VIOLATION'
      });
    }
    
    next();
  };
};

/**
 * Enhanced security middleware for sensitive operations
 * Requires recent authentication and specific permissions
 */
export const requireEnhancedSecurity = (maxAgeMinutes: number = 5, requiredPermissions: string[] = []) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
        code: 'AUTH_REQUIRED'
      });
    }
    
    // Check token age
    const tokenAge = Date.now() / 1000 - req.user.iat;
    if (tokenAge > maxAgeMinutes * 60) {
      return res.status(401).json({
        success: false,
        error: 'Recent authentication required for this operation',
        code: 'AUTH_TOO_OLD'
      });
    }
    
    // Check signature presence (ensures wallet signing)
    if (!req.user.signature || !req.user.messageHash) {
      return res.status(401).json({
        success: false,
        error: 'Wallet signature required for this operation',
        code: 'SIGNATURE_REQUIRED'
      });
    }
    
    // Check required permissions
    for (const permission of requiredPermissions) {
      if (!req.user.permissions || !req.user.permissions.includes(permission)) {
        return res.status(403).json({
          success: false,
          error: `Enhanced permission required: ${permission}`,
          code: 'ENHANCED_PERMISSION_DENIED'
        });
      }
    }
    
    next();
  };
};

/**
 * Development bypass middleware - ONLY for development/testing
 * DO NOT USE IN PRODUCTION
 */
export const devBypass = (req: Request, res: Response, next: NextFunction) => {
  if (process.env.NODE_ENV === 'production') {
    return requireAuth(req, res, next);
  }
  
  // In development, create a fake user if no auth is provided
  if (!req.user && process.env.DEV_BYPASS_AUTH === 'true') {
    console.warn('[DevBypass] Using development auth bypass - DO NOT USE IN PRODUCTION');
    req.user = {
      iss: 'pluto-wallet-server',
      sub: 'DEV_USER',
      aud: 'pluto-wallet-mobile',
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      walletAddress: 'DEV_USER',
      provider: 'privy',
      sessionId: 'dev-session',
      permissions: ['user:read', 'user:write'],
      messageHash: '',
      signature: '',
      nonce: ''
    } as PlutoJWTPayload;
    req.isAuthenticated = true;
  }
  
  next();
};