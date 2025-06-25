import crypto from 'crypto';

/**
 * Generate a 6-digit referral code from a user's public key
 * @param publicKey - The user's public key
 * @returns 6-character uppercase hex string
 */
export function generateReferralCodeFromPublicKey(publicKey: string): string {
  // Remove any prefixes and ensure we have the raw public key
  const cleanPublicKey = publicKey.replace(/^0x/, '');
  
  // Create SHA-256 hash of the public key
  const hash = crypto.createHash('sha256').update(cleanPublicKey).digest('hex');
  
  // Take first 6 characters and convert to uppercase for consistency
  const referralCode = hash.substring(0, 6).toUpperCase();
  
  return referralCode;
}

/**
 * Validate referral code format
 * @param code - The referral code to validate
 * @returns boolean indicating if code is valid format
 */
export function validateReferralCode(code: string): boolean {
  // Validate 6-character hex string
  return /^[A-F0-9]{6}$/.test(code.toUpperCase());
}

/**
 * Generate device fingerprint for self-referral prevention and cross-platform matching
 * Uses IP + simplified OS detection for better web/app compatibility
 * @param userAgent - Browser user agent
 * @param ipAddress - User's IP address
 * @returns Base64 encoded device fingerprint
 */
export function generateDeviceFingerprint(userAgent?: string, ipAddress?: string): string {
  const ua = userAgent || 'unknown';
  const ip = ipAddress || 'unknown';
  
  // Extract OS information that's consistent between web and app
  // Enhanced detection: Darwin/CFNetwork for iOS native apps
  const deviceOS = (ua.includes('iPhone') || ua.includes('iPad') || 
                   ua.includes('Darwin') || ua.includes('CFNetwork')) ? 'ios' : 
                  ua.includes('Android') ? 'android' : 'other';
  
  // Create fingerprint using IP + OS (more stable across web/app)
  const deviceInfo = `${ip}-${deviceOS}`;
  return Buffer.from(deviceInfo).toString('base64').substring(0, 32);
} 