import COLORS from '@/assets/colors';

export const formatOrderDirection = (direction: string) => {
  return direction === 'long' ? 'LONG' : 'SHORT';
};

export const formatOrderType = (orderType: string) => {
  switch (orderType?.toLowerCase()) {
    case 'market': return 'Market';
    case 'limit': return 'Limit';
    case 'triggermarket': return 'Stop Market';
    case 'triggerlimit': return 'Stop Limit';
    default: return orderType || 'Unknown';
  }
};

export const formatOrderStatus = (status: string) => {
  switch (status?.toLowerCase()) {
    case 'open': return 'Open';
    case 'filled': return 'Filled';
    case 'cancelled': return 'Cancelled';
    case 'partial': return 'Partially Filled';
    default: return status || 'Unknown';
  }
};

export const getOrderStatusColor = (status: string) => {
  switch (status?.toLowerCase()) {
    case 'open': return '#63D4FF';
    case 'filled': return '#34C759';
    case 'cancelled': return '#FF3B30';
    case 'partial': return '#FF9500';
    default: return COLORS.greyMid;
  }
};

export const getDirectionColor = (direction: string) => {
  return direction === 'long' ? '#34C759' : '#FF3B30';
};

export const calculateTokenBalances = (
  birdeyeData: any,
  solBalance: number | null,
  solPrice: number | null
) => {
  const tokenAddresses = {
    'Solana': 'So11111111111111111111111111111111111111112',
    'USDC': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    'SEND': 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa',
  };

  const balances: Record<string, { balance: string, usdValue: number }> = {};

  // Handle SOL balance (special case)
  balances['Solana'] = {
    balance: `${solBalance?.toFixed(3) || '0.000'} SOL`,
    usdValue: (solBalance || 0) * (solPrice || 0)
  };

  // Handle other tokens from birdeye data
  birdeyeData.tokens?.forEach((token: any) => {
    if (token.address === tokenAddresses['USDC']) {
      balances['USDC'] = {
        balance: `${parseFloat(token.balance).toFixed(2)} USDC`,
        usdValue: token.balanceInUSD || 0
      };
    } else if (token.address === tokenAddresses['SEND']) {
      balances['SEND'] = {
        balance: `${parseFloat(token.balance).toFixed(2)} SEND`,
        usdValue: token.balanceInUSD || 0
      };
    }
  });

  // Set default values if tokens not found
  if (!balances['USDC']) {
    balances['USDC'] = { balance: '0.00 USDC', usdValue: 0 };
  }
  if (!balances['SEND']) {
    balances['SEND'] = { balance: '0.00 SEND', usdValue: 0 };
  }

  return balances;
};

export const calculatePercentageFromAmount = (amount: number, balance: number): number => {
  if (balance <= 0) return 0;
  return Math.min(100, Math.max(0, (amount / balance) * 100));
};

export const calculateAmountFromPercentage = (percentage: number, balance: number): string => {
  if (balance <= 0) return '0';
  return (balance * (percentage / 100)).toFixed(2);
}; 