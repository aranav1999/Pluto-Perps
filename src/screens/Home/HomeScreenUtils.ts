// Helper function to format prices with appropriate decimal places and subscript notation
export const formatPrice = (price: number): string => {
  if (isNaN(price) || price === null || price === undefined) {
    return '0.00';
  }
  
  // For values >= 1, use standard formatting
  if (price >= 1) {
    return price.toFixed(2);
  }
  
  // For values < 1, check for leading zeros after decimal
  const priceStr = price.toString();
  const decimalIndex = priceStr.indexOf('.');
  
  if (decimalIndex === -1) {
    return priceStr;
  }
  
  const afterDecimal = priceStr.substring(decimalIndex + 1);
  let leadingZeros = 0;
  
  // Count leading zeros after decimal point
  for (let i = 0; i < afterDecimal.length; i++) {
    if (afterDecimal[i] === '0') {
      leadingZeros++;
    } else {
      break;
    }
  }
  
  // If there are 3 or more leading zeros, use subscript notation
  if (leadingZeros >= 3) {
    const significantDigits = afterDecimal.substring(leadingZeros);
    // Take fewer digits for cleaner display - only 3-4 digits
    const displayDigits = significantDigits.substring(0, 3);
    return `0.0${leadingZeros}${displayDigits}`;
  } else {
    // Use standard formatting for values with fewer leading zeros
    if (price >= 0.01) {
      return price.toFixed(4);
    } else {
      return price.toFixed(6);
    }
  }
};

// Helper function to format token amounts
export const formatTokenAmount = (amount: string | number, decimals?: number): string => {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (isNaN(num)) return '0';

  if (num >= 1000000) {
    return (num / 1000000).toFixed(2) + 'M';
  } else if (num >= 1000) {
    return (num / 1000).toFixed(2) + 'K';
  } else if (num >= 1) {
    return num.toFixed(2);
  } else {
    return num.toFixed(6);
  }
};

// Helper function to format USD values
export const formatUsdValue = (value: number): string => {
  if (value >= 1000) {
    return value.toFixed(0);
  } else if (value >= 1) {
    return value.toFixed(2);
  } else {
    return value.toFixed(3);
  }
}; 