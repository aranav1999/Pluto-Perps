import jwt from 'jsonwebtoken';
import { PublicKey } from '@solana/web3.js';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import crypto from 'crypto';

// JWT payload interface
export interface PlutoJWTPayload {
  iss: 'pluto-wallet-server';
  sub: string; // wallet address
  aud: 'pluto-wallet-mobile';
  exp: number;
  iat: number;
  
  // Pluto-specific claims
  walletAddress: string;
  provider: 'privy' | 'mwa' | 'turnkey';
  sessionId: string;
  permissions: string[];
  
  // Signature verification data
  messageHash: string;
  signature: string;
  nonce: string;
}

export interface RefreshTokenPayload {
  iss: 'pluto-wallet-server';
  sub: string;
  exp: number;
  iat: number;
  type: 'refresh';
  sessionId: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
}

export class AuthService {
  private static readonly JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production';
  private static readonly JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'your-super-secret-refresh-key-change-in-production';
  private static readonly ACCESS_TOKEN_EXPIRES_IN = '15m';
  private static readonly REFRESH_TOKEN_EXPIRES_IN = '7d';

  /**
   * Generate authentication message for wallet signing
   */
  static generateAuthMessage(walletAddress: string, nonce: string): string {
    const timestamp = Date.now();
    return `Welcome to Pluto Wallet!\n\nThis request will not trigger a blockchain transaction or cost any gas fees.\n\nWallet: ${walletAddress}\nNonce: ${nonce}\nTimestamp: ${timestamp}`;
  }

  /**
   * Generate a cryptographically secure nonce
   */
  static generateNonce(): string {
    return crypto.randomBytes(16).toString('hex');
  }

  /**
   * Verify Solana wallet signature
   */
  static verifyWalletSignature(
    message: string,
    signature: string,
    walletAddress: string
  ): boolean {
    try {
      // Convert message to bytes
      const messageBytes = new TextEncoder().encode(message);
      
      // Decode signature and public key
      const signatureBytes = bs58.decode(signature);
      const publicKey = new PublicKey(walletAddress);
      
      // Verify signature
      return nacl.sign.detached.verify(
        messageBytes,
        signatureBytes,
        publicKey.toBytes()
      );
    } catch (error) {
      console.error('[AuthService] Signature verification error:', error);
      return false;
    }
  }

  /**
   * Generate user permissions based on wallet address and provider
   */
  private static getUserPermissions(walletAddress: string, provider: string): string[] {
    const basePermissions = [
      'user:read',
      'user:write',
      'watchlist:read',
      'watchlist:write',
      'notifications:read',
      'wallet:read'
    ];

    // Add provider-specific permissions
    if (provider === 'privy') {
      basePermissions.push('social:read', 'social:write');
    }

    // Add trading permissions (could be conditional based on account verification)
    basePermissions.push('drift:read', 'perps:read');

    return basePermissions;
  }

  /**
   * Generate JWT tokens (access + refresh)
   */
  static generateTokens(
    walletAddress: string,
    provider: 'privy' | 'mwa' | 'turnkey',
    message: string,
    signature: string,
    nonce: string
  ): AuthTokens {
    const sessionId = crypto.randomUUID();
    const messageHash = crypto.createHash('sha256').update(message).digest('hex');
    const permissions = this.getUserPermissions(walletAddress, provider);

    // Access token payload
    const accessPayload: Omit<PlutoJWTPayload, 'exp' | 'iat'> = {
      iss: 'pluto-wallet-server',
      sub: walletAddress,
      aud: 'pluto-wallet-mobile',
      walletAddress,
      provider,
      sessionId,
      permissions,
      messageHash,
      signature,
      nonce
    };

    // Generate access token
    const accessToken = jwt.sign(accessPayload, this.JWT_SECRET, {
      expiresIn: this.ACCESS_TOKEN_EXPIRES_IN
    });

    // Refresh token payload
    const refreshPayload: Omit<RefreshTokenPayload, 'exp' | 'iat'> = {
      iss: 'pluto-wallet-server',
      sub: walletAddress,
      type: 'refresh',
      sessionId
    };

    // Generate refresh token
    const refreshToken = jwt.sign(refreshPayload, this.JWT_REFRESH_SECRET, {
      expiresIn: this.REFRESH_TOKEN_EXPIRES_IN
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: 15 * 60, // 15 minutes in seconds
      refreshExpiresIn: 7 * 24 * 60 * 60 // 7 days in seconds
    };
  }

  /**
   * Generate access token only (for simple auth)
   */
  static generateAccessToken(payload: Omit<PlutoJWTPayload, 'exp' | 'iat'>): string {
    return jwt.sign(payload, this.JWT_SECRET, {
      expiresIn: '24h' // 24 hours for simple auth
    });
  }

  /**
   * Verify and decode access token
   */
  static verifyAccessToken(token: string): PlutoJWTPayload | null {
    try {
      const decoded = jwt.verify(token, this.JWT_SECRET) as PlutoJWTPayload;
      
      // Validate token structure
      if (!decoded.walletAddress || !decoded.provider || !decoded.sessionId) {
        console.error('[AuthService] Invalid token structure');
        return null;
      }

      return decoded;
    } catch (error) {
      console.error('[AuthService] Token verification failed:', error);
      return null;
    }
  }

  /**
   * Verify and decode refresh token
   */
  static verifyRefreshToken(token: string): RefreshTokenPayload | null {
    try {
      const decoded = jwt.verify(token, this.JWT_REFRESH_SECRET) as RefreshTokenPayload;
      
      // Validate refresh token structure
      if (decoded.type !== 'refresh' || !decoded.sub || !decoded.sessionId) {
        console.error('[AuthService] Invalid refresh token structure');
        return null;
      }

      return decoded;
    } catch (error) {
      console.error('[AuthService] Refresh token verification failed:', error);
      return null;
    }
  }

  /**
   * Refresh access token using refresh token
   */
  static async refreshAccessToken(refreshToken: string): Promise<AuthTokens | null> {
    try {
      const decoded = this.verifyRefreshToken(refreshToken);
      if (!decoded) {
        return null;
      }

      // For refresh, we need to get user info from database
      // This is a simplified version - in production, you might want to 
      // store additional session info to recreate the full access token
      const walletAddress = decoded.sub;
      const sessionId = decoded.sessionId;

      // Generate new access token with minimal info (permissions will be re-evaluated)
      const accessPayload: Omit<PlutoJWTPayload, 'exp' | 'iat'> = {
        iss: 'pluto-wallet-server',
        sub: walletAddress,
        aud: 'pluto-wallet-mobile',
        walletAddress,
        provider: 'privy' as const, // Default provider, will be updated when we have session storage
        sessionId,
        permissions: this.getUserPermissions(walletAddress, 'unknown'),
        messageHash: '', // Empty for refreshed tokens
        signature: '', // Empty for refreshed tokens
        nonce: '' // Empty for refreshed tokens
      };

      const newAccessToken = jwt.sign(accessPayload, this.JWT_SECRET, {
        expiresIn: this.ACCESS_TOKEN_EXPIRES_IN
      });

      // Generate new refresh token to rotate
      const newRefreshPayload: Omit<RefreshTokenPayload, 'exp' | 'iat'> = {
        iss: 'pluto-wallet-server',
        sub: walletAddress,
        type: 'refresh',
        sessionId
      };

      const newRefreshToken = jwt.sign(newRefreshPayload, this.JWT_REFRESH_SECRET, {
        expiresIn: this.REFRESH_TOKEN_EXPIRES_IN
      });

      return {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        expiresIn: 15 * 60,
        refreshExpiresIn: 7 * 24 * 60 * 60
      };
    } catch (error) {
      console.error('[AuthService] Error refreshing token:', error);
      return null;
    }
  }

  /**
   * Validate nonce to prevent replay attacks
   */
  static isValidNonce(nonce: string | boolean): boolean {
    // In production, you should store used nonces in Redis or database
    // and check against them to prevent replay attacks
    // For now, we'll do basic validation
    return typeof nonce === 'string' && nonce.length === 32 && /^[a-f0-9]+$/.test(nonce);
  }

  /**
   * Extract bearer token from authorization header
   */
  static extractBearerToken(authHeader: string | undefined): string | null {
    if (!authHeader) return null;
    
    const parts = authHeader.split(' ');
    if (parts.length === 2 && parts[0] === 'Bearer') {
      return parts[1];
    }
    
    return null;
  }
}