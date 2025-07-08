import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { REHYDRATE } from 'redux-persist';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HELIUS_API_KEY, BIRDEYE_API_KEY } from '@env';
import { fetchUserAssets } from '@/modules/data-module/utils/fetch';
import { processAssetItems } from '@/modules/data-module/hooks/useFetchTokens';

const HIDDEN_TOKENS_STORAGE_KEY = '@pluto_wallet_hidden_tokens';

// Types for Helius portfolio data
export interface AssetItem {
  id: string;
  symbol?: string;
  name?: string;
  image?: string;
  assetType?: 'token' | 'nft' | 'cnft';
  token_info?: {
    balance: string;
    decimals: number;
    symbol: string;
    token_program?: string;
    price_info?: {
      price_per_token?: number;
      total_price?: number;
    };
  };
  [key: string]: any;
}

export interface HeliusPortfolioData {
  items: AssetItem[];
  nativeBalance?: {
    lamports: number;
  };
  total: number;
  limit: number;
  page: number;
  error?: string;
}

// Types for Birdeye portfolio data
export interface BirdeyeToken {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI?: string;
  balance: string;
  balanceInUSD: number;
  priceInUSD: number;
  change24h?: number;
  change24hPercent?: number;
}

export interface BirdeyePortfolioData {
  totalValueInUSD: number;
  tokens: BirdeyeToken[];
}

// Main portfolio state interface
export interface PortfolioState {
  // Helius data
  heliusData: HeliusPortfolioData;
  heliusLoading: boolean;
  heliusError: string | null;
  
  // Birdeye data
  birdeyeData: BirdeyePortfolioData;
  birdeyeLoading: boolean;
  birdeyeError: string | null;
  
  // Perp balance data
  perpBalance: number;
  perpBalanceLoading: boolean;
  hasPerpUserAccount: boolean;
  
  // Token visibility
  hiddenTokens: string[];
  
  // Computed values
  totalPortfolioValue: number;
  solBalance: number;
  solPrice: number;
  
  // Meta
  lastUpdated: number | null;
  isInitialized: boolean;
}

const initialState: PortfolioState = {
  heliusData: {
    items: [],
    total: 0,
    limit: 0,
    page: 1,
  },
  heliusLoading: false,
  heliusError: null,
  
  birdeyeData: {
    totalValueInUSD: 0,
    tokens: [],
  },
  birdeyeLoading: false,
  birdeyeError: null,
  
  perpBalance: 0,
  perpBalanceLoading: false,
  hasPerpUserAccount: false,
  
  hiddenTokens: [],
  
  totalPortfolioValue: 0,
  solBalance: 0,
  solPrice: 150, // Default fallback price
  
  lastUpdated: null,
  isInitialized: false,
};

const SOL_DECIMAL = 1000000000; // 1 SOL = 10^9 lamports

// Async thunk to fetch portfolio data from Helius
const fetchHeliusPortfolio = createAsyncThunk(
  'portfolio/fetchHeliusPortfolio',
  async (walletAddress: string, thunkAPI) => {
    try {
      const result = await fetchUserAssets(walletAddress);
      const processedItems = processAssetItems(result.items);
      
      return {
        items: processedItems,
        nativeBalance: result.nativeBalance,
        total: result.total,
        limit: result.limit,
        page: result.page,
      };
    } catch (error: any) {
      return thunkAPI.rejectWithValue(error.message || 'Failed to fetch Helius portfolio');
    }
  }
);

// Async thunk to fetch portfolio data from Birdeye
const fetchBirdeyePortfolio = createAsyncThunk(
  'portfolio/fetchBirdeyePortfolio',
  async (walletAddress: string, thunkAPI) => {
    try {
      if (!BIRDEYE_API_KEY) {
        throw new Error('Birdeye API key not configured');
      }

      const url = `https://public-api.birdeye.so/v1/wallet/token_list?wallet=${walletAddress}&chain=solana`;
      console.log('🐦 Fetching Birdeye portfolio:', url);
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-API-KEY': BIRDEYE_API_KEY,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('🐦 Birdeye API Error Response:', errorText);
        throw new Error(`Birdeye API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      
      // Check if the response indicates success
      if (data.success === false) {
        throw new Error(`Birdeye API error: ${data.message || 'Unknown error'}`);
      }

      // Handle Birdeye API response structure
      let tokens = [];
      let totalValue = 0;

      if (data.data) {
        totalValue = data.data.totalUsd || 0;
        tokens = data.data.items || [];
      } else if (Array.isArray(data)) {
        tokens = data;
      } else if (data.items) {
        tokens = data.items;
        totalValue = data.totalUsd || 0;
      }

      // Initial token processing without price change data
      const processedTokens = tokens.map((item: any) => {
        // Normalize SOL address
        let address = item.address || item.mint || item.token_address;
        if (item.symbol === 'SOL' || 
            address === 'So11111111111111111111111111111111111111111' ||
            address === 'solana' || 
            address === 'native') {
          address = 'So11111111111111111111111111111111111111112'; // Use standard SOL address
        }
        
        return {
          address,
          symbol: item.symbol || item.token_symbol || 'UNKNOWN',
          name: item.name || item.token_name || item.symbol || 'Unknown Token',
          decimals: item.decimals || 9,
          logoURI: item.logoURI || item.icon || item.image,
          balance: item.uiAmount ? item.uiAmount.toString() : (item.balance || '0'),
          balanceInUSD: item.valueUsd || item.usd_value || item.value_usd || 0,
          priceInUSD: item.priceUsd || item.price || item.price_usd || 0,
          change24h: 0,
          change24hPercent: 0,
        };
      });

      // Now fetch price change data for all tokens using multi_price API
      try {
        if (processedTokens.length > 0) {
          // Get all token addresses including SOL
          const tokenAddresses = processedTokens.map((token: BirdeyeToken) => token.address).join(',');
          const multiPriceUrl = `https://public-api.birdeye.so/defi/multi_price?list_address=${tokenAddresses}&chain=solana`;
          
          console.log('🐦 Fetching price changes for all tokens');
          
          const priceResponse = await fetch(multiPriceUrl, {
            method: 'GET',
            headers: {
              'X-API-KEY': BIRDEYE_API_KEY,
              'Content-Type': 'application/json',
            },
          });

          if (priceResponse.ok) {
            const priceData = await priceResponse.json();
            console.log('🐦 Price change data received:', Object.keys(priceData.data || {}).length, 'tokens');
            
            if (priceData.success && priceData.data) {
              processedTokens.forEach((token: BirdeyeToken, index: number) => {
                const priceInfo = priceData.data[token.address];
                if (priceInfo && priceInfo.priceChange24h !== undefined && priceInfo.priceChange24h !== null) {
                  if (priceInfo.value) {
                    processedTokens[index].priceInUSD = priceInfo.value;
                  }
                  processedTokens[index].change24hPercent = priceInfo.priceChange24h;
                  processedTokens[index].change24h = (processedTokens[index].priceInUSD * priceInfo.priceChange24h) / 100;
                  
                  if (token.symbol === 'SOL') {
                    console.log(`🐦 Updated SOL with ${priceInfo.priceChange24h}% change`);
                  }
                }
              });
            }
          } else {
            console.warn('🐦 Failed to fetch price change data, continuing without it');
          }
        }
      } catch (priceError) {
        console.warn('🐦 Error fetching price changes, continuing without them:', priceError);
      }

      return {
        totalValueInUSD: totalValue,
        tokens: processedTokens,
      };
    } catch (error: any) {
      console.error('🐦 Error in fetchBirdeyePortfolio:', error);
      return thunkAPI.rejectWithValue(error.message || 'Failed to fetch Birdeye portfolio');
    }
  }
);

// Async thunk to fetch SOL price (can be expanded to use multiple sources)
const fetchSolPrice = createAsyncThunk(
  'portfolio/fetchSolPrice',
  async (_, thunkAPI) => {
    try {
      // Using CoinGecko's free API to get SOL price
      const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd');
      const data = await response.json();
      
      if (data.solana?.usd) {
        return data.solana.usd;
      }
      
      throw new Error('Failed to get SOL price');
    } catch (error: any) {
      console.warn('Failed to fetch SOL price, using fallback:', error.message);
      return 150; // Fallback price
    }
  }
);

// Async thunk to fetch all portfolio data
const fetchAllPortfolioData = createAsyncThunk(
  'portfolio/fetchAllPortfolioData',
  async (walletAddress: string, thunkAPI) => {
    const dispatch = thunkAPI.dispatch as any;
    
    // Fetch all data in parallel
    const promises = [
      dispatch(fetchHeliusPortfolio(walletAddress)),
      dispatch(fetchBirdeyePortfolio(walletAddress)),
      dispatch(fetchSolPrice()),
    ];
    
    await Promise.allSettled(promises);
    
    return walletAddress;
  }
);

// Async thunk to load hidden tokens from AsyncStorage
const loadHiddenTokens = createAsyncThunk(
  'portfolio/loadHiddenTokens',
  async (_, thunkAPI) => {
    try {
      const storedTokens = await AsyncStorage.getItem(HIDDEN_TOKENS_STORAGE_KEY);
      if (storedTokens) {
        return JSON.parse(storedTokens) as string[];
      }
      return [];
    } catch (error: any) {
      console.error('Failed to load hidden tokens:', error);
      return [];
    }
  }
);

// Async thunk to save hidden tokens to AsyncStorage
const saveHiddenTokens = createAsyncThunk(
  'portfolio/saveHiddenTokens',
  async (hiddenTokens: string[], thunkAPI) => {
    try {
      await AsyncStorage.setItem(HIDDEN_TOKENS_STORAGE_KEY, JSON.stringify(hiddenTokens));
      return hiddenTokens;
    } catch (error: any) {
      console.error('Failed to save hidden tokens:', error);
      return thunkAPI.rejectWithValue(error.message);
    }
  }
);

// Async thunk to toggle and save hidden tokens
const toggleAndSaveTokenVisibility = createAsyncThunk(
  'portfolio/toggleAndSaveTokenVisibility',
  async (tokenAddress: string, { getState }) => {
    // Get current state
    const state = getState() as any;
    const currentHiddenTokens = state.portfolio.hiddenTokens as string[];
    
    // Calculate new hidden tokens array
    const index = currentHiddenTokens.indexOf(tokenAddress);
    const newHiddenTokens = index > -1 
      ? currentHiddenTokens.filter(addr => addr !== tokenAddress)
      : [...currentHiddenTokens, tokenAddress];
    
    // Save to AsyncStorage
    try {
      await AsyncStorage.setItem(HIDDEN_TOKENS_STORAGE_KEY, JSON.stringify(newHiddenTokens));
      return newHiddenTokens;
    } catch (error: any) {
      console.error('Failed to save hidden tokens:', error);
      throw error;
    }
  }
);

const portfolioSlice = createSlice({
  name: 'portfolio',
  initialState,
  reducers: {
    clearPortfolioData: (state) => {
      state.heliusData = initialState.heliusData;
      state.birdeyeData = initialState.birdeyeData;
      state.totalPortfolioValue = 0;
      state.solBalance = 0;
      state.lastUpdated = null;
      state.isInitialized = false;
      // Don't clear hiddenTokens as they should persist
    },
    toggleTokenVisibility: (state, action: PayloadAction<string>) => {
      const tokenAddress = action.payload;
      const index = state.hiddenTokens.indexOf(tokenAddress);
      if (index > -1) {
        state.hiddenTokens.splice(index, 1);
      } else {
        state.hiddenTokens.push(tokenAddress);
      }
    },
    setTokenVisibility: (state, action: PayloadAction<{ tokenAddress: string; hidden: boolean }>) => {
      const { tokenAddress, hidden } = action.payload;
      const index = state.hiddenTokens.indexOf(tokenAddress);
      if (hidden && index === -1) {
        state.hiddenTokens.push(tokenAddress);
      } else if (!hidden && index > -1) {
        state.hiddenTokens.splice(index, 1);
      }
    },
    resetTokenVisibility: (state) => {
      state.hiddenTokens = [];
    },
    updateComputedValues: (state) => {
      // Calculate SOL balance from Helius data
      const nativeBalanceLamports = state.heliusData.nativeBalance?.lamports || 0;
      state.solBalance = nativeBalanceLamports > 0 ? (nativeBalanceLamports / SOL_DECIMAL) : 0;
      
      // Use Birdeye data for token values if available, otherwise fall back to Helius
      let spotWalletTotal = 0;
      
      if (state.birdeyeData.tokens?.length > 0) {
        // Use Birdeye data for more accurate pricing
        const tokensValue = state.birdeyeData.tokens.reduce((total, token) => {
          // Skip SOL token to avoid double-counting since Birdeye includes SOL as a token
          if (token.symbol === 'SOL' || token.address === 'So11111111111111111111111111111111111111112') {
            return total;
          }
          return total + (token.balanceInUSD || 0);
        }, 0);
        
        // Add SOL value
        const solValue = state.solBalance * state.solPrice;
        spotWalletTotal = tokensValue + solValue;
      } else {
        // Fall back to Helius data
        const tokens = state.heliusData.items?.filter(item => item.assetType === 'token') || [];
        const tokensValue = tokens.reduce((total, token) => {
          const tokenBalance = token.token_info ? 
            parseFloat((parseInt(token.token_info.balance) / Math.pow(10, token.token_info.decimals)).toFixed(token.token_info.decimals)) : 0;
          const tokenPrice = token.token_info?.price_info?.price_per_token || 0;
          return total + (tokenBalance * tokenPrice);
        }, 0);
        
        // Add SOL value
        const solValue = state.solBalance * state.solPrice;
        spotWalletTotal = tokensValue + solValue;
      }
      
      // Total portfolio value = spot wallet + perp balance
      state.totalPortfolioValue = spotWalletTotal + state.perpBalance;
    },
    setPerpBalance: (state, action: PayloadAction<{ balance: number; hasUserAccount: boolean }>) => {
      state.perpBalance = action.payload.balance;
      state.hasPerpUserAccount = action.payload.hasUserAccount;
      portfolioSlice.caseReducers.updateComputedValues(state);
    },
    setPerpBalanceLoading: (state, action: PayloadAction<boolean>) => {
      state.perpBalanceLoading = action.payload;
    },
    clearPerpBalance: (state) => {
      state.perpBalance = 0;
      state.hasPerpUserAccount = false;
      portfolioSlice.caseReducers.updateComputedValues(state);
    },
  },
  extraReducers: (builder) => {
    // Helius portfolio
    builder
      .addCase(fetchHeliusPortfolio.pending, (state) => {
        state.heliusLoading = true;
        state.heliusError = null;
      })
      .addCase(fetchHeliusPortfolio.fulfilled, (state, action) => {
        state.heliusLoading = false;
        state.heliusData = action.payload;
        state.lastUpdated = Date.now();
        portfolioSlice.caseReducers.updateComputedValues(state);
      })
      .addCase(fetchHeliusPortfolio.rejected, (state, action) => {
        state.heliusLoading = false;
        state.heliusError = action.payload as string;
      });

    // Birdeye portfolio
    builder
      .addCase(fetchBirdeyePortfolio.pending, (state) => {
        state.birdeyeLoading = true;
        state.birdeyeError = null;
      })
      .addCase(fetchBirdeyePortfolio.fulfilled, (state, action) => {
        state.birdeyeLoading = false;
        state.birdeyeData = action.payload;
        state.lastUpdated = Date.now();
        portfolioSlice.caseReducers.updateComputedValues(state);
      })
      .addCase(fetchBirdeyePortfolio.rejected, (state, action) => {
        state.birdeyeLoading = false;
        state.birdeyeError = action.payload as string;
      });

    // SOL price
    builder
      .addCase(fetchSolPrice.fulfilled, (state, action) => {
        state.solPrice = action.payload;
        portfolioSlice.caseReducers.updateComputedValues(state);
      });

    // All portfolio data
    builder
      .addCase(fetchAllPortfolioData.fulfilled, (state, action) => {
        state.isInitialized = true;
        portfolioSlice.caseReducers.updateComputedValues(state);
      });

    // Hidden tokens
    builder
      .addCase(loadHiddenTokens.fulfilled, (state, action) => {
        state.hiddenTokens = action.payload;
      })
      .addCase(saveHiddenTokens.fulfilled, (state, action) => {
        state.hiddenTokens = action.payload;
      })
      .addCase(toggleAndSaveTokenVisibility.fulfilled, (state, action) => {
        state.hiddenTokens = action.payload;
      });

    // Handle Redux Persist rehydration
    builder
      .addCase(REHYDRATE, (state, action: any) => {
        if (action.payload?.portfolio?.hiddenTokens) {
          state.hiddenTokens = action.payload.portfolio.hiddenTokens;
        }
      });
  },
});

export const { clearPortfolioData, toggleTokenVisibility, setTokenVisibility, resetTokenVisibility, updateComputedValues, setPerpBalance, setPerpBalanceLoading, clearPerpBalance } = portfolioSlice.actions;

export { 
  fetchHeliusPortfolio, 
  fetchBirdeyePortfolio, 
  fetchSolPrice, 
  fetchAllPortfolioData,
  loadHiddenTokens,
  saveHiddenTokens,
  toggleAndSaveTokenVisibility
};

export default portfolioSlice.reducer; 