import express, { Request, Response } from 'express';
import { AuthService } from '../services/authService';
import { authLimiter, strictLimiter } from '../middleware/rateLimiting';
import { auditLogger } from '../middleware/auditLogger';

const router = express.Router();

/**
 * POST /api/auth/authenticate
 * Authenticate user with wallet signature and get JWT tokens
 */
router.post('/authenticate', authLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const { walletAddress, signature, message, nonce, provider } = req.body;

    // Validate required fields
    if (!walletAddress || !signature || !message || !nonce || !provider) {
      auditLogger.logAuthentication(
        walletAddress || 'unknown',
        provider || 'unknown',
        false,
        req.ip || 'unknown',
        req.get('User-Agent') || 'unknown',
        'Missing required fields'
      );

      res.status(400).json({
        success: false,
        error: 'Missing required fields: walletAddress, signature, message, nonce, provider',
        code: 'MISSING_REQUIRED_FIELDS'
      });
      return;
    }

    // Validate provider
    const validProviders = ['privy', 'mwa', 'turnkey'];
    if (!validProviders.includes(provider)) {
      auditLogger.logAuthentication(
        walletAddress,
        provider,
        false,
        req.ip || 'unknown',
        req.get('User-Agent') || 'unknown',
        'Invalid provider'
      );

      res.status(400).json({
        success: false,
        error: 'Invalid provider. Must be one of: privy, mwa, turnkey',
        code: 'INVALID_PROVIDER'
      });
      return;
    }

    // Validate nonce format
    if (!AuthService.isValidNonce(nonce)) {
      auditLogger.logAuthentication(
        walletAddress,
        provider,
        false,
        req.ip || 'unknown',
        req.get('User-Agent') || 'unknown',
        'Invalid nonce format'
      );

      res.status(400).json({
        success: false,
        error: 'Invalid nonce format',
        code: 'INVALID_NONCE'
      });
      return;
    }

    // Generate expected message
    const expectedMessage = AuthService.generateAuthMessage(walletAddress, nonce);
    
    // Verify the message matches expected format
    if (message !== expectedMessage) {
      auditLogger.logAuthentication(
        walletAddress,
        provider,
        false,
        req.ip || 'unknown',
        req.get('User-Agent') || 'unknown',
        'Message format mismatch'
      );

      res.status(400).json({
        success: false,
        error: 'Invalid message format',
        code: 'INVALID_MESSAGE'
      });
      return;
    }

    // Verify wallet signature
    const isValidSignature = AuthService.verifyWalletSignature(message, signature, walletAddress);
    
    if (!isValidSignature) {
      auditLogger.logAuthentication(
        walletAddress,
        provider,
        false,
        req.ip || 'unknown',
        req.get('User-Agent') || 'unknown',
        'Invalid signature'
      );

      res.status(401).json({
        success: false,
        error: 'Invalid wallet signature',
        code: 'INVALID_SIGNATURE'
      });
      return;
    }

    // Generate JWT tokens
    const tokens = AuthService.generateTokens(walletAddress, provider, message, signature, nonce);

    // Log successful authentication
    auditLogger.logAuthentication(
      walletAddress,
      provider,
      true,
      req.ip || 'unknown',
      req.get('User-Agent') || 'unknown'
    );

    console.log(`[AuthRoutes] Successful authentication for wallet: ${walletAddress.substring(0, 8)}... via ${provider}`);

    res.status(200).json({
      success: true,
      ...tokens,
      user: {
        walletAddress,
        provider
      }
    });

  } catch (error) {
    console.error('[AuthRoutes] Authentication error:', error);
    
    auditLogger.logAuthentication(
      req.body.walletAddress || 'unknown',
      req.body.provider || 'unknown',
      false,
      req.ip || 'unknown',
      req.get('User-Agent') || 'unknown',
      error instanceof Error ? error.message : 'Unknown error'
    );

    res.status(500).json({
      success: false,
      error: 'Authentication service error',
      code: 'AUTH_SERVICE_ERROR'
    });
  }
});

/**
 * POST /api/auth/refresh
 * Refresh access token using refresh token
 */
router.post('/refresh', authLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      res.status(400).json({
        success: false,
        error: 'Refresh token is required',
        code: 'MISSING_REFRESH_TOKEN'
      });
      return;
    }

    // Refresh the tokens
    const newTokens = await AuthService.refreshAccessToken(refreshToken);

    if (!newTokens) {
      res.status(401).json({
        success: false,
        error: 'Invalid or expired refresh token',
        code: 'INVALID_REFRESH_TOKEN'
      });
      return;
    }

    console.log('[AuthRoutes] Token refresh successful');

    res.status(200).json({
      success: true,
      ...newTokens
    });

  } catch (error) {
    console.error('[AuthRoutes] Token refresh error:', error);
    
    res.status(500).json({
      success: false,
      error: 'Token refresh service error',
      code: 'REFRESH_SERVICE_ERROR'
    });
  }
});

/**
 * POST /api/auth/simple-login
 * Simple login - create JWT token based on wallet address only
 * No signing required - works for all users
 */
router.post('/simple-login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { walletAddress, provider } = req.body;

    // Basic validation
    if (!walletAddress || typeof walletAddress !== 'string') {
      res.status(400).json({
        success: false,
        error: 'Wallet address is required',
        code: 'INVALID_WALLET_ADDRESS'
      });
      return;
    }

    // Basic Solana address validation
    if (walletAddress.length < 32 || walletAddress.length > 44) {
      res.status(400).json({
        success: false,
        error: 'Invalid wallet address format',
        code: 'INVALID_WALLET_ADDRESS'
      });
      return;
    }

    console.log(`[SimpleLogin] Creating token for wallet: ${walletAddress.substring(0, 8)}...`);

    // Create JWT payload
    const payload = {
      iss: 'pluto-wallet-server' as const,
      sub: walletAddress,
      aud: 'pluto-wallet-mobile' as const,
      walletAddress,
      provider: (provider || 'unknown') as 'privy' | 'mwa' | 'turnkey',
      sessionId: `simple-${Date.now()}`,
      permissions: ['basic'],
      messageHash: 'simple-auth',
      signature: 'simple-auth',
      nonce: 'simple-auth'
    };

    // Generate JWT token
    const accessToken = AuthService.generateAccessToken(payload);

    // Log successful authentication
    auditLogger.logAuthentication(
      walletAddress,
      provider || 'unknown',
      true,
      req.ip || 'unknown',
      req.get('User-Agent') || 'unknown',
      'Simple authentication successful'
    );

    console.log(`[SimpleLogin] ✅ Token created for wallet: ${walletAddress.substring(0, 8)}...`);

    res.json({
      success: true,
      accessToken,
      expiresIn: 24 * 60 * 60, // 24 hours in seconds
      tokenType: 'Bearer',
      user: {
        walletAddress,
        provider: provider || 'unknown'
      }
    });

  } catch (error) {
    console.error('[SimpleLogin] Error creating simple token:', error);
    
    auditLogger.logAuthentication(
      req.body.walletAddress?.substring(0, 8) + '...' || 'unknown',
      req.body.provider || 'unknown',
      false,
      req.ip || 'unknown',
      req.get('User-Agent') || 'unknown',
      error instanceof Error ? error.message : 'Simple token creation failed'
    );

    res.status(500).json({
      success: false,
      error: 'Failed to create authentication token',
      code: 'TOKEN_CREATION_FAILED'
    });
  }
});

/**
 * POST /api/auth/secure-session
 * Create secure session with additional validation
 * Harder to spoof than simple wallet address auth
 */
router.post('/secure-session', async (req: Request, res: Response): Promise<void> => {
  try {
    const { 
      walletAddress, 
      provider, 
      deviceId, 
      timestamp, 
      appVersion, 
      sessionData 
    } = req.body;

    // Get security headers
    const appInstance = req.headers['x-app-instance'] as string;
    const sessionContext = req.headers['x-session-context'] as string;

    // Basic validation
    if (!walletAddress || !deviceId || !appInstance) {
      res.status(400).json({
        success: false,
        error: 'Missing required security parameters',
        code: 'MISSING_SECURITY_PARAMS'
      });
      return;
    }

    // Validate wallet address format
    if (walletAddress.length < 32 || walletAddress.length > 44) {
      res.status(400).json({
        success: false,
        error: 'Invalid wallet address format',
        code: 'INVALID_WALLET_ADDRESS'
      });
      return;
    }

    // Validate device ID matches header
    if (deviceId !== appInstance) {
      res.status(400).json({
        success: false,
        error: 'Device ID validation failed',
        code: 'DEVICE_VALIDATION_FAILED'
      });
      return;
    }

    // Validate timestamp (request should be recent)
    const now = Date.now();
    if (!timestamp || Math.abs(now - timestamp) > 60000) { // 1 minute tolerance
      res.status(400).json({
        success: false,
        error: 'Request timestamp validation failed',
        code: 'TIMESTAMP_VALIDATION_FAILED'
      });
      return;
    }

    // Validate session context header
    let contextData;
    try {
      contextData = JSON.parse(sessionContext || '{}');
      if (contextData.source !== 'pluto-mobile-app') {
        throw new Error('Invalid source');
      }
    } catch {
      res.status(400).json({
        success: false,
        error: 'Session context validation failed',
        code: 'CONTEXT_VALIDATION_FAILED'
      });
      return;
    }

    console.log(`[SecureSession] Creating secure session for wallet: ${walletAddress.substring(0, 8)}...`);
    console.log(`[SecureSession] Device ID: ${deviceId.substring(0, 16)}...`);
    console.log(`[SecureSession] App Version: ${appVersion}`);

    // Create JWT payload with additional security claims
    const sessionId = `secure_${Date.now()}_${Math.random().toString(36).substring(2)}`;
    const payload = {
      iss: 'pluto-wallet-server' as const,
      sub: walletAddress,
      aud: 'pluto-wallet-mobile' as const,
      walletAddress,
      provider: (provider || 'unknown') as 'privy' | 'mwa' | 'turnkey',
      sessionId,
      permissions: ['basic'],
      // Security-specific claims
      deviceId,
      appVersion: appVersion || 'unknown',
      sessionType: 'secure',
      createdAt: now,
      // Auth placeholder values for compatibility
      messageHash: `secure-session-${sessionId}`,
      signature: `secure-session-${sessionId}`,
      nonce: `secure-session-${sessionId}`
    };

    // Generate JWT token (24-hour expiry)
    const accessToken = AuthService.generateAccessToken(payload);

    // Log successful session creation
    auditLogger.logAuthentication(
      walletAddress,
      provider || 'unknown',
      true,
      req.ip || 'unknown',
      req.get('User-Agent') || 'unknown',
      `Secure session created - Device: ${deviceId.substring(0, 16)}...`
    );

    console.log(`[SecureSession] ✅ Secure session created for wallet: ${walletAddress.substring(0, 8)}...`);

    res.json({
      success: true,
      accessToken,
      sessionId,
      expiresIn: 24 * 60 * 60, // 24 hours in seconds
      tokenType: 'Bearer',
      user: {
        walletAddress,
        provider: provider || 'unknown'
      }
    });

  } catch (error) {
    console.error('[SecureSession] Error creating secure session:', error);
    
    auditLogger.logAuthentication(
      req.body.walletAddress?.substring(0, 8) + '...' || 'unknown',
      req.body.provider || 'unknown',
      false,
      req.ip || 'unknown',
      req.get('User-Agent') || 'unknown',
      error instanceof Error ? error.message : 'Secure session creation failed'
    );

    res.status(500).json({
      success: false,
      error: 'Failed to create secure session',
      code: 'SESSION_CREATION_FAILED'
    });
  }
});

/**
 * POST /api/auth/generate-nonce
 * Generate a nonce for wallet signing
 */
router.post('/generate-nonce', async (req: Request, res: Response): Promise<void> => {
  try {
    const { walletAddress } = req.body;

    if (!walletAddress) {
      res.status(400).json({
        success: false,
        error: 'Wallet address is required',
        code: 'MISSING_WALLET_ADDRESS'
      });
      return;
    }

    const nonce = AuthService.generateNonce();
    const message = AuthService.generateAuthMessage(walletAddress, nonce);

    res.status(200).json({
      success: true,
      nonce,
      message,
      walletAddress
    });

  } catch (error) {
    console.error('[AuthRoutes] Nonce generation error:', error);
    
    res.status(500).json({
      success: false,
      error: 'Nonce generation error',
      code: 'NONCE_SERVICE_ERROR'
    });
  }
});

/**
 * POST /api/auth/logout
 * Logout user (currently just validates token)
 */
router.post('/logout', strictLimiter, async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body;

    // In a more complete implementation, you would:
    // 1. Blacklist the refresh token
    // 2. Store revoked tokens in Redis/Database
    // 3. Clean up any user sessions

    console.log('[AuthRoutes] User logout');

    res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });

  } catch (error) {
    console.error('[AuthRoutes] Logout error:', error);
    
    res.status(500).json({
      success: false,
      error: 'Logout service error',
      code: 'LOGOUT_SERVICE_ERROR'
    });
  }
});

/**
 * GET /api/auth/verify
 * Verify current token (for health checks)
 */
router.get('/verify', async (req: Request, res: Response): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = AuthService.extractBearerToken(authHeader);

    if (!token) {
      res.status(401).json({
        success: false,
        error: 'No token provided',
        code: 'NO_TOKEN'
      });
      return;
    }

    const user = AuthService.verifyAccessToken(token);

    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Invalid token',
        code: 'INVALID_TOKEN'
      });
      return;
    }

    res.status(200).json({
      success: true,
      user: {
        walletAddress: user.walletAddress,
        provider: user.provider,
        permissions: user.permissions,
        expiresAt: user.exp
      }
    });

  } catch (error) {
    console.error('[AuthRoutes] Token verification error:', error);
    
    res.status(500).json({
      success: false,
      error: 'Token verification error',
      code: 'VERIFICATION_ERROR'
    });
  }
});

export default router;