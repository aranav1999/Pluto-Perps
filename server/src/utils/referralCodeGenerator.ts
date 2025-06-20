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
 * Generate device fingerprint for self-referral prevention
 * @param userAgent - Browser user agent
 * @param ipAddress - User's IP address
 * @returns SHA-256 hash of device characteristics
 */
export function generateDeviceFingerprint(userAgent?: string, ipAddress?: string): string {
  const deviceInfo = `${userAgent || 'unknown'}_${ipAddress || 'unknown'}`;
  return crypto.createHash('sha256').update(deviceInfo).digest('hex');
} 