import BN from 'bn.js';

/**
 * Utility functions for precise arithmetic operations with BN
 * to maintain exact lamports precision throughout the withdrawal flow
 */

export const USDC_DECIMALS = 6;
export const USDC_PRECISION = new BN(10).pow(new BN(USDC_DECIMALS)); // 1,000,000

/**
 * Convert decimal USDC amount to precise BN lamports
 * Uses string-based conversion to avoid floating point errors
 */
export function usdcToLamports(usdcAmount: string | number): BN {
  const amountStr = typeof usdcAmount === 'number' ? usdcAmount.toString() : usdcAmount;
  
  // Handle empty or invalid input
  if (!amountStr || amountStr === '' || amountStr === '.') {
    return new BN(0);
  }
  
  // Split into integer and decimal parts
  const parts = amountStr.split('.');
  const integerPart = parts[0] || '0';
  const decimalPart = (parts[1] || '').padEnd(USDC_DECIMALS, '0').slice(0, USDC_DECIMALS);
  
  // Convert to lamports: integer * 1e6 + decimal
  const integerLamports = new BN(integerPart).mul(USDC_PRECISION);
  const decimalLamports = new BN(decimalPart);
  
  return integerLamports.add(decimalLamports);
}

/**
 * Convert BN lamports to decimal USDC string with specified precision
 */
export function lamportsToUsdc(lamports: BN, decimals: number = 6): string {
  if (lamports.isZero()) {
    return '0';
  }
  
  const precision = new BN(10).pow(new BN(USDC_DECIMALS));
  const integerPart = lamports.div(precision);
  const fractionalPart = lamports.mod(precision);
  
  // Format fractional part with leading zeros
  const fractionalStr = fractionalPart.toString().padStart(USDC_DECIMALS, '0');
  
  // Trim trailing zeros from fractional part
  const trimmedFractional = fractionalStr.replace(/0+$/, '');
  
  if (trimmedFractional === '') {
    return integerPart.toString();
  }
  
  // Apply requested decimal precision
  const limitedFractional = trimmedFractional.slice(0, decimals);
  return `${integerPart.toString()}.${limitedFractional}`;
}

/**
 * Compare two BN amounts with optional tolerance for rounding errors
 */
export function bnEquals(a: BN, b: BN, tolerance: BN = new BN(0)): boolean {
  const diff = a.sub(b).abs();
  return diff.lte(tolerance);
}

/**
 * Get the maximum possible amount considering a small buffer for transaction fees/rounding
 */
export function getMaxWithdrawable(totalBalance: BN, bufferLamports: number = 1000): BN {
  const buffer = new BN(bufferLamports);
  if (totalBalance.lte(buffer)) {
    return new BN(0);
  }
  return totalBalance.sub(buffer);
}

/**
 * Validate if an amount can be withdrawn from available balance
 */
export function canWithdraw(requestedLamports: BN, availableLamports: BN, bufferLamports: number = 1000): boolean {
  const maxWithdrawable = getMaxWithdrawable(availableLamports, bufferLamports);
  return requestedLamports.lte(maxWithdrawable);
}

/**
 * Auto-adjust withdrawal amount if it's very close to available balance (within 1%)
 */
export function adjustWithdrawalAmount(requestedLamports: BN, availableLamports: BN): {
  adjustedAmount: BN;
  wasAdjusted: boolean;
  adjustmentPercent: number;
} {
  if (requestedLamports.lte(availableLamports)) {
    return {
      adjustedAmount: requestedLamports,
      wasAdjusted: false,
      adjustmentPercent: 0
    };
  }
  
  const difference = requestedLamports.sub(availableLamports);
  const diffPercent = difference.mul(new BN(10000)).div(requestedLamports).toNumber() / 100; // Calculate percentage with 2 decimal precision
  
  // If within 1% and we have at least 0.01 USDC available, auto-adjust
  if (diffPercent <= 1 && availableLamports.gte(new BN(10000))) { // 10,000 lamports = 0.01 USDC
    const adjustedAmount = getMaxWithdrawable(availableLamports, 1000);
    return {
      adjustedAmount,
      wasAdjusted: true,
      adjustmentPercent: diffPercent
    };
  }
  
  return {
    adjustedAmount: requestedLamports,
    wasAdjusted: false,
    adjustmentPercent: diffPercent
  };
}

/**
 * Format BN amount for display purposes with proper decimal handling
 */
export function formatBNForDisplay(amount: BN, maxDecimals: number = 6): string {
  const decimalAmount = lamportsToUsdc(amount, maxDecimals);
  const numericAmount = parseFloat(decimalAmount);
  
  if (numericAmount === 0) return '0';
  
  // For very small amounts (< 0.001), show more decimals
  if (numericAmount < 0.001 && numericAmount > 0) {
    return numericAmount.toFixed(6);
  }
  // For small amounts (< 1), show 4 decimals
  else if (numericAmount < 1) {
    return numericAmount.toFixed(4);
  }
  // For medium amounts (< 100), show 2 decimals
  else if (numericAmount < 100) {
    return numericAmount.toFixed(2);
  }
  // For large amounts (< 1000), show 1 decimal
  else if (numericAmount < 1000) {
    return numericAmount.toFixed(1);
  }
  // For very large amounts, show no decimals
  else {
    return Math.floor(numericAmount).toLocaleString();
  }
}

/**
 * Parse user input string to BN lamports with validation
 */
export function parseUserInputToLamports(input: string): {
  lamports: BN;
  isValid: boolean;
  error?: string;
} {
  try {
    // Handle empty input
    if (!input || input === '' || input === '.') {
      return { lamports: new BN(0), isValid: true };
    }
    
    // Validate input format
    const regex = /^\d*\.?\d*$/;
    if (!regex.test(input)) {
      return { 
        lamports: new BN(0), 
        isValid: false, 
        error: 'Invalid number format' 
      };
    }
    
    // Check for too many decimal places
    const parts = input.split('.');
    if (parts.length > 2 || (parts[1] && parts[1].length > USDC_DECIMALS)) {
      return { 
        lamports: new BN(0), 
        isValid: false, 
        error: `Maximum ${USDC_DECIMALS} decimal places allowed` 
      };
    }
    
    const lamports = usdcToLamports(input);
    return { lamports, isValid: true };
  } catch (error) {
    return { 
      lamports: new BN(0), 
      isValid: false, 
      error: 'Failed to parse amount' 
    };
  }
}

/**
 * Convert decimal amount to base units for any token with specified decimals
 */
export function toTokenBaseUnits(amount: string | number, decimals: number): BN {
  const amountStr = typeof amount === 'number' ? amount.toString() : amount;
  
  // Handle empty or invalid input
  if (!amountStr || amountStr === '' || amountStr === '.') {
    return new BN(0);
  }
  
  // Split into integer and decimal parts
  const parts = amountStr.split('.');
  const integerPart = parts[0] || '0';
  const decimalPart = (parts[1] || '').padEnd(decimals, '0').slice(0, decimals);
  
  // Convert to base units: integer * 10^decimals + decimal
  const precision = new BN(10).pow(new BN(decimals));
  const integerBaseUnits = new BN(integerPart).mul(precision);
  const decimalBaseUnits = new BN(decimalPart);
  
  return integerBaseUnits.add(decimalBaseUnits);
}

/**
 * Convert BN base units to decimal string with specified decimals
 */
export function fromTokenBaseUnits(baseUnits: BN, decimals: number, displayDecimals: number = 6): string {
  if (baseUnits.isZero()) {
    return '0';
  }
  
  const precision = new BN(10).pow(new BN(decimals));
  const integerPart = baseUnits.div(precision);
  const fractionalPart = baseUnits.mod(precision);
  
  // Format fractional part with leading zeros
  const fractionalStr = fractionalPart.toString().padStart(decimals, '0');
  
  // Trim trailing zeros from fractional part
  const trimmedFractional = fractionalStr.replace(/0+$/, '');
  
  if (trimmedFractional === '') {
    return integerPart.toString();
  }
  
  // Apply requested decimal precision
  const limitedFractional = trimmedFractional.slice(0, displayDecimals);
  return `${integerPart.toString()}.${limitedFractional}`;
}

/**
 * Parse user input string to BN base units for any token with validation
 */
export function parseUserInputToTokenBaseUnits(input: string, decimals: number): {
  baseUnits: BN;
  isValid: boolean;
  error?: string;
} {
  try {
    // Handle empty input
    if (!input || input === '' || input === '.') {
      return { baseUnits: new BN(0), isValid: true };
    }
    
    // Validate input format
    const regex = /^\d*\.?\d*$/;
    if (!regex.test(input)) {
      return { 
        baseUnits: new BN(0), 
        isValid: false, 
        error: 'Invalid number format' 
      };
    }
    
    // Check for too many decimal places
    const parts = input.split('.');
    if (parts.length > 2 || (parts[1] && parts[1].length > decimals)) {
      return { 
        baseUnits: new BN(0), 
        isValid: false, 
        error: `Maximum ${decimals} decimal places allowed` 
      };
    }
    
    const baseUnits = toTokenBaseUnits(input, decimals);
    return { baseUnits, isValid: true };
  } catch (error) {
    return { 
      baseUnits: new BN(0), 
      isValid: false, 
      error: 'Failed to parse amount' 
    };
  }
}