function formatUsdValue(tokenAmount, tokenPrice) {
  if (!tokenAmount || !tokenPrice) return '$0.00';
  
  const usdValue = tokenAmount * tokenPrice;
  
  if (usdValue < 0.01) {
    return '<$0.01';
  }
  
  if (usdValue >= 1000000) {
    return '$' + (usdValue / 1000000).toFixed(2) + 'M';
  }
  
  if (usdValue >= 1000) {
    return '$' + (usdValue / 1000).toFixed(2) + 'K';
  }
  
  return '$' + usdValue.toFixed(2);
}

console.log('Testing USD conversion:');
console.log('500 SEND at $0.0025 per token:', formatUsdValue(500, 0.0025));
console.log('1000 SOL at $150 per token:', formatUsdValue(1000, 150));
console.log('100 USDC at $1 per token:', formatUsdValue(100, 1));
console.log('5000000 tokens at $0.1 per token:', formatUsdValue(5000000, 0.1)); 