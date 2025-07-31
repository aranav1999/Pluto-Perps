import { DEFAULT_IMAGES } from '@/shared/config/constants';

export const TOKEN_ADDRESSES: Record<string, string> = {
  // Main tokens
  'SOL': 'So11111111111111111111111111111111111111112',
  'USDC': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'USDT': 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  'BTC': '9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E', 
  'ETH': '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
  'SEND': 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa',
  
  // Supported Perp Markets
  'BNB': '9gP2kCy3wA1ctvYWQk75guqXuHfrEomqydHLtcTCqiLa',
  'SUI': 'F2mTaXqaokfqyWCYhUTTERkmyR9xpWaeCKbP8QPjSxRt',
  'XRP': 'HfoQLWjFqK6D1vG6tYFqy5UGCyuKhxfgpTpXfvCvQE7e',
  'WIF': 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  'BONK': 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  '1MBONK': 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  'JUP': 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  'PYTH': 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3',
  'JTO': 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
  'TAO': 'AFbX8oGjGpmVFywbVouvhQSRmiW2aR1mohfahi4Y2AdB',
  'HYPE': '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv',
  'TIA': 'DBTBTKf5onXdhFzhbFpEm4HdcTgT37UhfcmnUYvr22Z9',
  'W': '85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ',
  'TNSR': 'TNSRxcUxoT9xBG3de7PiJyTDYu7kskLqcpddxnEJAS6',
  'DRIFT': 'DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7',
  'APT': 'APTtLg2Jp5m4i8G8222W2A829T8T4A5g1uJ5g1uJ5g1u',
  'DOGE': 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  'AVAX': 'KgV1GvrHQmRBY8sHQQeUKwTm2r2h8t4C8qt12Cw1HVE',
  'MATIC': 'Gz7VkD4MacbEB6yC5XD3HcumEiYx2EtDYYrfikGsvopG',
  'OP': 'AHyXst4YhJ6sgs9HMWkSBbgQ5VYmhZq6EzKHrtVCKbXc',
  'ARB': '7dHbWXmci3dT8UFYWYZweBLXgycu7Y3iL6trKn1Y7ARj',
  'NEAR': '9cTqzKy8wGaJagLMJvf4qSttcJBJaMk8QWq2VzMhfWFR',
};

export const TOKEN_IMAGES: Record<string, string> = {
  // Main tokens
  'SOL': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
  'USDC': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png',
  'USDT': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB/logo.png',
  'BTC': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E/logo.png',
  'ETH': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs/logo.png',
  
  // Supported Perp Markets
  'BNB': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9gP2kCy3wA1ctvYWQk75guqXuHfrEomqydHLtcTCqiLa/logo.png',
  'SUI': 'https://pbs.twimg.com/profile_images/1928528183466373120/4xpp6RSr_400x400.jpg',
  'XRP': 'https://pbs.twimg.com/profile_images/1864533793945640960/7aJUzLpc_400x400.jpg',
  'WIF': 'https://dd.dexscreener.com/ds-data/tokens/solana/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm.png',
  'BONK': 'https://arweave.net/hQiPZOsRZXGXBJd_82PhVdlM_hACsT_q6wqwf5cSY7I',
  '1MBONK': 'https://arweave.net/hQiPZOsRZXGXBJd_82PhVdlM_hACsT_q6wqwf5cSY7I',
  'JUP': 'https://static.jup.ag/jup/logo.png',
  'PYTH': 'https://pyth.network/token.svg',
  'JTO': 'https://assets.coingecko.com/coins/images/32732/standard/jto.png',
  'TAO': 'https://s2.coinmarketcap.com/static/img/coins/64x64/22974.png',
  'HYPE': 'https://wsrv.nl/?w=32&h=32&url=https%3A%2F%2Fipfs.io%2Fipfs%2Fbafkreiehvxni7jkd7m2fxdlg64j7pfxfe47r4tx32i375ozwzp4rvuq3ia&dpr=2&quality=80',
  'TIA': 'https://assets.coingecko.com/coins/images/31967/standard/tia.jpg',
  'W': 'https://assets.coingecko.com/coins/images/35087/standard/womrhole_logo_full_color_rgb_2000px_72ppi_fb766ac85a.png',
  'TNSR': 'https://assets.coingecko.com/coins/images/30591/standard/TNSR.png',
  'DRIFT': 'https://assets.coingecko.com/coins/images/34629/standard/Drift_logo.png',
  'APT': 'https://assets.coingecko.com/coins/images/26455/standard/aptos_round.png',
  'DOGE': 'https://assets.coingecko.com/coins/images/5/standard/dogecoin.png',
  'AVAX': 'https://assets.coingecko.com/coins/images/12559/standard/Avalanche_Circle_RedWhite_Trans.png',
  'MATIC': 'https://assets.coingecko.com/coins/images/4713/standard/matic-token-icon.png',
  'OP': 'https://assets.coingecko.com/coins/images/25244/standard/Optimism.png',
  'ARB': 'https://assets.coingecko.com/coins/images/16547/standard/photo_2023-03-29_21.47.00.jpeg',
  'NEAR': 'https://assets.coingecko.com/coins/images/10365/standard/near.jpg',
  
  // Additional common tokens that might appear in transactions
  'RENDER': 'https://assets.coingecko.com/coins/images/11636/standard/rndr.png',
  'INJ': 'https://assets.coingecko.com/coins/images/12882/standard/Secondary_Symbol.png',
  'LINK': 'https://assets.coingecko.com/coins/images/877/standard/chainlink-new-logo.png',
  'RLB': 'https://assets.coingecko.com/coins/images/30197/standard/RLB.png',
  'WEN': 'https://bafkreifrjzab5qjbkjdnogh3froc4udrqe4cothha366bwfkdx5qxhfjfm.ipfs.cf-ipfs.com/',
  'HNT': 'https://assets.coingecko.com/coins/images/4284/standard/Helium_HNT.png',
  'BOME': 'https://assets.coingecko.com/coins/images/35808/standard/book_of_meme.png',
  'MEW': 'https://assets.coingecko.com/coins/images/36478/standard/cat_in_a_dogs_world.jpg',
  'POPCAT': 'https://assets.coingecko.com/coins/images/31661/standard/popcat.png',
  'MOODENG': 'https://assets.coingecko.com/coins/images/35631/standard/moo-deng.png',
  
  // Others - using direct image import fallback
  'SEND': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa/logo.png',
};

/**
 * Get a safe token image URL with automatic fallbacks for static mappings only
 * Dynamic fetching is now handled by TokenImage component
 * @param symbol Token symbol
 * @param tokenAddress Optional token address for fallback
 * @returns Always returns a valid image URL string
 */
export const getTokenImageUrl = (symbol: string, tokenAddress?: string): string => {
  if (!symbol || typeof symbol !== 'string') {
    return TOKEN_IMAGES['SOL'];
  }
  
  // Clean the symbol
  const cleanSymbol = symbol
    .trim()
    .toUpperCase()
    .replace(/^(1M|1K|1000)/, '')
    .replace(/-PERP$/, '')
    .replace(/\s+/g, '');
    
  // Try direct lookup
  let imageUrl = TOKEN_IMAGES[cleanSymbol];
  
  // Try without numbers at the end
  if (!imageUrl) {
    const withoutNumbers = cleanSymbol.replace(/\d+$/, '');
    imageUrl = TOKEN_IMAGES[withoutNumbers];
  }
  
  // Try original symbol
  if (!imageUrl && symbol !== cleanSymbol) {
    imageUrl = TOKEN_IMAGES[symbol.toUpperCase()];
  }
  
  // Final fallback to SOL
  return imageUrl || TOKEN_IMAGES['SOL'];
}; 