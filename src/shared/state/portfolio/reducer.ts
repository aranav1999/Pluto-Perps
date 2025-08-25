import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { REHYDRATE } from 'redux-persist';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HELIUS_API_KEY, BIRDEYE_API_KEY } from '@env';
import { fetchUserAssets } from '@/modules/data-module/utils/fetch';
import { processAssetItems } from '@/modules/data-module/hooks/useFetchTokens';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { driftBalanceCache } from '@/shared/services/driftBalanceCache';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import { triggerPositionsRefresh } from '../perpsPositions';
import type { WithdrawFlowState, WithdrawErrorType } from '@/services/withdrawFlowManager';
import type { DepositFlowState, DepositErrorCode } from '@/services/depositFlowManager';
import { fetchUserPositions } from '@/shared/state/perpsPositions/reducer';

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
  perpBalanceRaw: string; // BN as string for precise lamports
  perpBalanceLoading: boolean;
  hasPerpUserAccount: boolean;
  freeCollateral: number;
  freeCollateralRaw: string; // BN as string for precise lamports
  
  // Withdrawal flow state
  withdrawFlowState: WithdrawFlowState;
  withdrawFlowProgress: number;
  withdrawFlowError: string | null;
  withdrawFlowErrorType: WithdrawErrorType | null;
  withdrawFlowCanRetry: boolean;
  
  // Deposit flow state
  depositFlowState: DepositFlowState;
  depositFlowProgress: number;
  depositFlowError: string | null;
  depositFlowErrorType: DepositErrorCode | null;
  depositFlowCanRetry: boolean;
  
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
  perpBalanceRaw: '0',
  perpBalanceLoading: false,
  hasPerpUserAccount: false,
  freeCollateral: 0,
  freeCollateralRaw: '0',
  
  // Withdrawal flow initial state
  withdrawFlowState: 'idle',
  withdrawFlowProgress: 0,
  withdrawFlowError: null,
  withdrawFlowErrorType: null,
  withdrawFlowCanRetry: false,
  
  // Deposit flow initial state
  depositFlowState: 'idle',
  depositFlowProgress: 0,
  depositFlowError: null,
  depositFlowErrorType: null,
  depositFlowCanRetry: false,
  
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
    
    // ✅ FIXED: Prioritize Birdeye API for consistent data, make Helius optional
    const promises = [
      dispatch(fetchBirdeyePortfolio(walletAddress)), // Primary data source
      dispatch(fetchSolPrice()), // Always needed for fallback calculations
    ];
    
    // Add Helius as optional fallback data source
    try {
      promises.push(dispatch(fetchHeliusPortfolio(walletAddress)));
    } catch (error) {
      console.warn('⚠️ Helius API not available, using Birdeye only:', error);
    }
    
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

// ✅ Add action to trigger full balance refresh after perp operations
const refreshAllBalancesAfterPerpOperation = createAsyncThunk(
  'portfolio/refreshAllBalancesAfterPerpOperation',
  async (walletAddress: string, { dispatch }) => {
    console.log('🔄 Refreshing all balances after perp operation for:', walletAddress);
    
    // ✅ ALWAYS fetch fresh portfolio data (spot balances) - never skip this
    console.log('💰 Always refreshing spot balances regardless of perp account status...');
    const refreshPromises: Promise<any>[] = [
      dispatch(fetchAllPortfolioData(walletAddress))
    ];
    
    // ✅ ENHANCED: More tolerant perp balance refresh strategy
    try {
      const driftService = unifiedDriftManager.getDriftService();
      if (driftService) {
        console.log('✅ Drift service available, attempting perp balance refresh...');
        
        // ✅ Always attempt perp balance refresh - let the enhanced logic handle account issues
        refreshPromises.push(dispatch(refreshPerpBalance(walletAddress)));
        console.log('✅ Added perp balance refresh to promises');
      } else {
        console.log('⏭️ Skipping perp balance refresh - Drift service not available');
      }
    } catch (error) {
      console.warn('⚠️ Error setting up perp balance refresh, but continuing with spot refresh:', error);
      // Don't let perp issues stop spot balance refresh
    }
    
    // ✅ Wait for all refreshes to complete (spot + perp if available)
    await Promise.allSettled(refreshPromises);
    
    // Signal that positions should also be refreshed
    // This will be picked up by components that use positions
    dispatch(triggerPositionsRefresh(walletAddress));
    
    return walletAddress;
  }
);

// Add thunk to clear all caches and refresh everything (including positions)
const refreshAllDataComprehensive = createAsyncThunk(
  'portfolio/refreshAllDataComprehensive',
  async (walletAddress: string, { dispatch }) => {
    console.log('🔄 Comprehensive refresh: clearing all caches and refreshing spot + perp data');
    
    // ✅ ALWAYS fetch fresh portfolio data (spot balances) from Birdeye - this is critical
    console.log('💰 Starting comprehensive spot balance refresh (Birdeye primary)...');
    const refreshPromises: Promise<any>[] = [
      dispatch(fetchAllPortfolioData(walletAddress)) // Now prioritizes Birdeye
    ];
    
    // ✅ ENHANCED: More resilient perp balance refresh
    try {
      const driftService = unifiedDriftManager.getDriftService();
      if (driftService) {
        console.log('✅ Drift service available for comprehensive refresh, adding perp balance refresh...');
        
        // ✅ Use the enhanced perp balance refresh that has fallback strategies
        refreshPromises.push(dispatch(refreshPerpBalance(walletAddress)));
        console.log('✅ Added enhanced perp balance refresh to comprehensive refresh');
      } else {
        console.log('⏭️ Skipping perp balance refresh in comprehensive refresh - Drift service not available');
      }
    } catch (error) {
      console.warn('⚠️ Error setting up perp refresh in comprehensive refresh, continuing with spot only:', error);
      // Spot balance refresh should always proceed regardless of perp issues
    }
    
    // Signal positions refresh (this will handle its own account checking)
    dispatch(triggerPositionsRefresh(walletAddress));
    
    // ✅ ENHANCED: Also explicitly fetch positions to ensure hasUserAccount is updated
    // triggerPositionsRefresh only invalidates cache - we need actual fetch for account status
    try {
      const driftService = unifiedDriftManager.getDriftService();
      if (driftService) {
        console.log('🔄 Comprehensive refresh: Explicitly fetching positions to update account status...');
        refreshPromises.push(dispatch(fetchUserPositions({ walletAddress, forceRefresh: true, source: 'background' })));
      }
    } catch (error) {
      console.warn('⚠️ Error setting up positions fetch in comprehensive refresh:', error);
    }
    
    // ✅ Wait for all refreshes to complete
    console.log('⏳ Waiting for all comprehensive refresh operations to complete...');
    await Promise.allSettled(refreshPromises);
    
    console.log('✅ Comprehensive refresh completed');
    return walletAddress;
  }
);

// ✅ Add action to refresh perp balance specifically
const refreshPerpBalance = createAsyncThunk(
  'portfolio/refreshPerpBalance',
  async (walletAddress: string, { dispatch, getState, rejectWithValue }) => {
    console.log('🔄 Refreshing perp balance with enhanced fallback strategy for:', walletAddress);
    
    try {
      // First, try to get the drift service from unified manager
      let driftService = unifiedDriftManager.isReady() ? await unifiedDriftManager.waitForDriftService() : null;
      
      // If drift service is not available, try to get it from data prefetch service as fallback
      if (!driftService) {
        console.log('⚠️ Unified drift service not ready, checking data prefetch service...');
        driftService = dataPrefetchService.getDriftService();
      }
      
      // If still no drift service, wait for initialization
      if (!driftService) {
        console.log('⏳ Waiting for drift service initialization...');
        driftService = await unifiedDriftManager.waitForDriftService();
      }
      
      if (!driftService) {
        console.warn('❌ No drift service available for perp balance refresh after all attempts');
        
        // Try to load from cache as last resort
        try {
          const cachedBalance = await driftBalanceCache.getLastKnownBalance(walletAddress);
          if (cachedBalance) {
            console.log('📦 Using cached balance as fallback:', cachedBalance.balance);
            dispatch(setPerpBalance({ 
              balance: cachedBalance.balance, 
              hasUserAccount: cachedBalance.hasUserAccount,
              freeCollateral: cachedBalance.freeCollateral || 0
            }));
            
            return { 
              balance: cachedBalance.balance, 
              hasUserAccount: cachedBalance.hasUserAccount,
              freeCollateral: cachedBalance.freeCollateral || 0,
              fromCache: true
            };
          }
        } catch (cacheError) {
          console.warn('⚠️ Failed to load cached balance:', cacheError);
        }
        
        return rejectWithValue('Drift service not available');
      }      
      // ✅ ENHANCED STRATEGY: Try to fetch balances directly first, then check account existence
      try {
        // Try to get balance data directly - if this succeeds, account definitely exists
        const [
          totalCollateral,
          freeCollateral,
          marginRequirement,
          unrealizedPnl,
          unrealizedFundingPnl
        ] = await Promise.all([
          driftService.getTotalCollateral(),
          driftService.getFreeCollateral(),
          driftService.getMarginRequirement(),
          driftService.getUnrealizedPerpPnl(),
          driftService.getUnrealizedFundingPnl()
        ]);

        // Convert from BN to number (assuming USDC with 6 decimals) and preserve raw BN
        const totalCollateralUsd = totalCollateral.toNumber() / 1e6;
        const freeCollateralUsd = freeCollateral.toNumber() / 1e6;
        const marginRequirementUsd = marginRequirement.toNumber() / 1e6;
        const unrealizedPnlUsd = unrealizedPnl.toNumber() / 1e6;
        const unrealizedFundingPnlUsd = unrealizedFundingPnl.toNumber() / 1e6;
        
        // ✅ If we got balances successfully, account definitely exists
        console.log('✅ Direct balance fetch succeeded - account exists and has balances');
        
        // Update Redux state with balance and freeCollateral, including raw BN values
        dispatch(setPerpBalance({ 
          balance: totalCollateralUsd,
          balanceRaw: totalCollateral.toString(),
          hasUserAccount: true, 
          freeCollateral: freeCollateralUsd,
          freeCollateralRaw: freeCollateral.toString()
        }));
        
        console.log('✅ Perp balance fetched via direct strategy:', {
          totalCollateral: totalCollateralUsd,
          freeCollateral: freeCollateralUsd,
          marginRequirement: marginRequirementUsd,
          unrealizedPnl: unrealizedPnlUsd,
          unrealizedFundingPnl: unrealizedFundingPnlUsd
        });
        
        // Cache the balance data
        try {
          await driftBalanceCache.storeBalance(walletAddress, {
            balance: totalCollateralUsd,
            hasUserAccount: true,
            freeCollateral: freeCollateralUsd,
            marginRequirement: marginRequirementUsd,
            unrealizedPnl: unrealizedPnlUsd,
            unrealizedFundingPnl: unrealizedFundingPnlUsd
          });
        } catch (cacheError) {
          console.warn('⚠️ Failed to cache balance:', cacheError);
        }
        
        // Trigger positions refresh in background - don't wait for it
        dispatch(triggerPositionsRefresh(walletAddress));
        
        // ✅ CRITICAL FIX: Update verification cache when balance fetch succeeds
        try {
          const { createAccountCacheService } = await import('@/shared/hooks/useAccountCache');
          const cacheService = createAccountCacheService(dispatch);
          const currentSubAccount = driftService.getActiveSubAccountId();
          
          cacheService.cacheVerification({
            walletAddress,
            subAccountId: currentSubAccount,
            hasAccount: true, // Balance fetch succeeded - account definitely exists
            source: 'balance_fetch'
          });
          console.log('✅ Updated verification cache from successful balance fetch');
        } catch (cacheError) {
          console.warn('⚠️ Failed to update verification cache from balance fetch:', cacheError);
        }
        
        return { balance: totalCollateralUsd, hasUserAccount: true, freeCollateral: freeCollateralUsd, fromCache: false };
        
      } catch (balanceError) {
        console.log('💰 Direct balance fetch failed, falling back to account existence check...');
        console.warn('⚠️ Balance fetch error:', balanceError);
        
        // ✅ FALLBACK STRATEGY: Check if user account exists only if balance fetch fails
        try {
          const hasUserAccount = await driftService.hasUserAccount();
          
          if (hasUserAccount) {
            console.log('✅ Account exists but balance fetch failed - likely temporary network issue');
            
            // Try to load from cache since we know account exists but can't get current balance
            try {
              const cachedBalance = await driftBalanceCache.getLastKnownBalance(walletAddress);
              if (cachedBalance) {
                console.log('📦 Using cached balance since account exists but balance fetch failed:', cachedBalance.balance);
                dispatch(setPerpBalance({ 
                  balance: cachedBalance.balance, 
                  hasUserAccount: true,
                  freeCollateral: cachedBalance.freeCollateral || 0
                }));
                
                return { 
                  balance: cachedBalance.balance, 
                  hasUserAccount: true,
                  freeCollateral: cachedBalance.freeCollateral || 0,
                  fromCache: true
                };
              }
            } catch (cacheError) {
              console.warn('⚠️ Failed to load cached balance:', cacheError);
            }
            
            // ✅ CONSERVATIVE: If no cache available, don't assume account exists - let user verify
            console.log('⚠️ Account verification uncertain - keeping existing state rather than assuming account exists');
            
            // Get current state to preserve existing values when uncertain
            const currentState = (getState() as any).portfolio;
            
            // Don't change account status when uncertain - preserve existing state
            return { 
              balance: currentState.perpBalance || 0, 
              hasUserAccount: currentState.hasPerpUserAccount || false, 
              freeCollateral: currentState.freeCollateral || 0, 
              fromCache: false 
            };
          } else {
            console.log('ℹ️ No perp user account found');
            
            // Update Redux state for no account
            dispatch(setPerpBalance({ 
              balance: 0, 
              hasUserAccount: false, 
              freeCollateral: 0 
            }));
            
            // Cache the no-account state
            try {
              await driftBalanceCache.storeBalance(walletAddress, {
                balance: 0,
                hasUserAccount: false,
                freeCollateral: 0,
                marginRequirement: 0,
                unrealizedPnl: 0,
                unrealizedFundingPnl: 0
              });
            } catch (cacheError) {
              console.warn('⚠️ Failed to cache no-account state:', cacheError);
            }
            
            return { balance: 0, hasUserAccount: false, freeCollateral: 0, fromCache: false };
          }
        } catch (accountCheckError) {
          console.warn('⚠️ Both balance fetch and account check failed:', accountCheckError);
          
          // ✅ FINAL FALLBACK: Try cache regardless of account check failure
          try {
            const cachedBalance = await driftBalanceCache.getLastKnownBalance(walletAddress);
            if (cachedBalance) {
              console.log('📦 Using cached balance as final fallback:', cachedBalance.balance);
              dispatch(setPerpBalance({ 
                balance: cachedBalance.balance, 
                hasUserAccount: cachedBalance.hasUserAccount,
                freeCollateral: cachedBalance.freeCollateral || 0
              }));
              
              return { 
                balance: cachedBalance.balance, 
                hasUserAccount: cachedBalance.hasUserAccount,
                freeCollateral: cachedBalance.freeCollateral || 0,
                fromCache: true
              };
            }
          } catch (cacheError) {
            console.warn('⚠️ Failed to load cached balance as final fallback:', cacheError);
          }
          
          // Truly no options left
          throw new Error('Unable to refresh balance: all strategies failed');
        }
      }
    } catch (error) {
      console.error('❌ Failed to refresh perp balance:', error);
      
      // Try to get cached balance as final last resort
      try {
          const cachedBalance = await driftBalanceCache.getLastKnownBalance(walletAddress);
          if (cachedBalance) {
            console.log('📦 Using cached balance after complete error:', cachedBalance.balance);
            dispatch(setPerpBalance({ 
              balance: cachedBalance.balance, 
              hasUserAccount: cachedBalance.hasUserAccount,
              freeCollateral: cachedBalance.freeCollateral || 0
            }));
            
            return { 
              balance: cachedBalance.balance, 
              hasUserAccount: cachedBalance.hasUserAccount,
              freeCollateral: cachedBalance.freeCollateral || 0,
              fromCache: true
            };
          }
        } catch (cacheError) {
          console.warn('⚠️ Failed to load cached balance after complete error:', cacheError);
        }
      
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch perp balance');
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
      // ✅ FIXED: SOL balance will now come from Birdeye data, not Helius
      // Keep Helius as fallback only when Birdeye data is not available
      
      // Use Birdeye data for token values if available, otherwise fall back to Helius
      let spotWalletTotal = 0;
      
      if (state.birdeyeData.tokens?.length > 0) {
        // ✅ FIXED: Use Birdeye data for ALL tokens including SOL - no more race condition!
        spotWalletTotal = state.birdeyeData.tokens.reduce((total, token) => {
          return total + (token.balanceInUSD || 0);
        }, 0);
        
        // ✅ FIXED: Extract SOL balance from Birdeye data for consistency
        const solToken = state.birdeyeData.tokens.find(token => 
          token.symbol === 'SOL' || token.address === 'So11111111111111111111111111111111111111112'
        );
        if (solToken) {
          state.solBalance = parseFloat(solToken.balance || '0');
        }
      } else {
        // Fall back to Helius data when Birdeye is not available
        const nativeBalanceLamports = state.heliusData.nativeBalance?.lamports || 0;
        state.solBalance = nativeBalanceLamports > 0 ? (nativeBalanceLamports / SOL_DECIMAL) : 0;
        
        const tokens = state.heliusData.items?.filter(item => item.assetType === 'token') || [];
        const tokensValue = tokens.reduce((total, token) => {
          const tokenBalance = token.token_info ? 
            parseFloat((parseInt(token.token_info.balance) / Math.pow(10, token.token_info.decimals)).toFixed(token.token_info.decimals)) : 0;
          const tokenPrice = token.token_info?.price_info?.price_per_token || 0;
          return total + (tokenBalance * tokenPrice);
        }, 0);
        
        // Add SOL value from Helius
        const solValue = state.solBalance * state.solPrice;
        spotWalletTotal = tokensValue + solValue;
      }
      
      // Total portfolio value = spot wallet + perp balance
      const oldTotalValue = state.totalPortfolioValue;
      state.totalPortfolioValue = spotWalletTotal + state.perpBalance;
    },
    setPerpBalance: (state, action: PayloadAction<{ balance: number; balanceRaw?: string; hasUserAccount: boolean; freeCollateral?: number; freeCollateralRaw?: string }>) => {
      const oldPerpBalance = state.perpBalance;
      const oldTotalValue = state.totalPortfolioValue;
      const oldFreeCollateral = state.freeCollateral;
      
      state.perpBalance = action.payload.balance;
      if (action.payload.balanceRaw !== undefined) {
        state.perpBalanceRaw = action.payload.balanceRaw;
      }
      state.hasPerpUserAccount = action.payload.hasUserAccount;
      if (action.payload.freeCollateral !== undefined) {
        state.freeCollateral = action.payload.freeCollateral;
      }
      if (action.payload.freeCollateralRaw !== undefined) {
        state.freeCollateralRaw = action.payload.freeCollateralRaw;
      }
      
      // Always update computed values when perp balance changes
      portfolioSlice.caseReducers.updateComputedValues(state);
      
      console.log('📊 Redux setPerpBalance:', {
        oldPerpBalance,
        newPerpBalance: state.perpBalance,
        oldFreeCollateral,
        newFreeCollateral: state.freeCollateral,
        hasUserAccount: state.hasPerpUserAccount,
        actionPayload: action.payload
      });
    },
    setPerpBalanceLoading: (state, action: PayloadAction<boolean>) => {
      state.perpBalanceLoading = action.payload;
    },
    clearPerpBalance: (state) => {
      state.perpBalance = 0;
      state.perpBalanceRaw = '0';
      state.hasPerpUserAccount = false;
      state.freeCollateral = 0;
      state.freeCollateralRaw = '0';
      portfolioSlice.caseReducers.updateComputedValues(state);
    },
    
    // ✅ Add action to invalidate cache and force refresh
    invalidatePortfolioCache: (state) => {
      console.log('🗑️ Invalidating portfolio cache to force fresh data');
      state.lastUpdated = null;
      state.isInitialized = false;
      // Reset loading states to allow fresh fetch
      state.heliusLoading = false;
      state.birdeyeLoading = false;
      state.perpBalanceLoading = false;
    },
    
    // ✅ Add action to mark that perp operation completed (for triggering refresh)
    markPerpOperationCompleted: (state, action: PayloadAction<{ operationType: 'deposit' | 'withdraw'; amount: number }>) => {
      const { operationType, amount } = action.payload;
      console.log(`✅ Perp ${operationType} completed: ${amount}. Cache will be refreshed.`);
      
      // Mark cache as stale to trigger refresh
      state.lastUpdated = Date.now() - (10 * 60 * 1000); // Make it 10 minutes old to force refresh
      state.isInitialized = false;
    },
    
    // ✅ NEW: Comprehensive account deletion state handler
    handleAccountDeletion: (state, action: PayloadAction<{ 
      deletedSubAccountId: number; 
      walletAddress: string; 
      txSignature: string; 
      message: string 
    }>) => {
      const { deletedSubAccountId, walletAddress, txSignature, message } = action.payload;
      console.log(`🗑️ Redux: Handling account deletion for subaccount ${deletedSubAccountId}:`, message);
      
      // Clear all perp-related states
      state.perpBalance = 0;
      state.hasPerpUserAccount = false;
      state.freeCollateral = 0;
      state.perpBalanceLoading = false;
      
      // Mark cache as completely stale to force fresh fetch on next interaction
      state.lastUpdated = null;
      state.isInitialized = false;
      
      // Recompute values to ensure UI reflects the cleared state
      portfolioSlice.caseReducers.updateComputedValues(state);
      
      console.log('🗑️ Redux Portfolio: Account deletion state cleared', {
        deletedSubAccountId,
        perpBalance: state.perpBalance,
        hasPerpUserAccount: state.hasPerpUserAccount,
        freeCollateral: state.freeCollateral,
        txSignature
      });
    },

    // ✅ NEW: Withdrawal flow state management
    setWithdrawFlowState: (state, action: PayloadAction<{
      state: WithdrawFlowState;
      progress?: number;
      currentStep?: string;
    }>) => {
      state.withdrawFlowState = action.payload.state;
      if (action.payload.progress !== undefined) {
        state.withdrawFlowProgress = action.payload.progress;
      }
      
      // Clear error when starting new flow or completing
      if (action.payload.state === 'idle' || action.payload.state === 'completed') {
        state.withdrawFlowError = null;
        state.withdrawFlowErrorType = null;
        state.withdrawFlowCanRetry = false;
      }
    },

    setWithdrawFlowError: (state, action: PayloadAction<{
      error: string;
      errorType: WithdrawErrorType;
      canRetry: boolean;
    }>) => {
      state.withdrawFlowError = action.payload.error;
      state.withdrawFlowErrorType = action.payload.errorType;
      state.withdrawFlowCanRetry = action.payload.canRetry;
      state.withdrawFlowState = 'failed';
    },

    clearWithdrawFlowState: (state) => {
      state.withdrawFlowState = 'idle';
      state.withdrawFlowProgress = 0;
      state.withdrawFlowError = null;
      state.withdrawFlowErrorType = null;
      state.withdrawFlowCanRetry = false;
    },

    setWithdrawFlowProgress: (state, action: PayloadAction<number>) => {
      state.withdrawFlowProgress = action.payload;
    },

    // ✅ NEW: Deposit flow state management
    setDepositFlowState: (state, action: PayloadAction<{
      state: DepositFlowState;
      progress?: number;
      currentStep?: string;
    }>) => {
      state.depositFlowState = action.payload.state;
      if (action.payload.progress !== undefined) {
        state.depositFlowProgress = action.payload.progress;
      }
      
      // Clear error when starting new flow or completing
      if (action.payload.state === 'idle' || action.payload.state === 'completed') {
        state.depositFlowError = null;
        state.depositFlowErrorType = null;
        state.depositFlowCanRetry = false;
      }
    },

    setDepositFlowError: (state, action: PayloadAction<{
      error: string;
      errorType: DepositErrorCode;
      canRetry: boolean;
    }>) => {
      state.depositFlowError = action.payload.error;
      state.depositFlowErrorType = action.payload.errorType;
      state.depositFlowCanRetry = action.payload.canRetry;
      state.depositFlowState = 'failed';
    },

    clearDepositFlowState: (state) => {
      state.depositFlowState = 'idle';
      state.depositFlowProgress = 0;
      state.depositFlowError = null;
      state.depositFlowErrorType = null;
      state.depositFlowCanRetry = false;
    },

    setDepositFlowProgress: (state, action: PayloadAction<number>) => {
      state.depositFlowProgress = action.payload;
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
        // ✅ CRITICAL FIX: Set isInitialized on ANY successful portfolio data load
        state.isInitialized = true;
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
        // ✅ CRITICAL FIX: Set isInitialized on ANY successful portfolio data load
        state.isInitialized = true;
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
      })
      .addCase(fetchAllPortfolioData.rejected, (state, action) => {
        console.error('Error fetching portfolio data:', action.error);
        state.heliusLoading = false;
        state.birdeyeLoading = false;
        state.heliusError = action.error.message || 'Failed to fetch portfolio data';
        state.birdeyeError = action.error.message || 'Failed to fetch portfolio data';
        state.isInitialized = true; // Still mark as initialized even on error to prevent retry loops
      })
      
      // Handle refreshPerpBalance
      .addCase(refreshPerpBalance.pending, (state) => {
        state.perpBalanceLoading = true;
      })
      .addCase(refreshPerpBalance.fulfilled, (state, action) => {
        state.perpBalanceLoading = false;
        // The balance is already updated by the setPerpBalance dispatch in the thunk
      })
      .addCase(refreshPerpBalance.rejected, (state, action) => {
        state.perpBalanceLoading = false;
        console.error('Error refreshing perp balance:', action.payload);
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

    // ✅ Handle refresh after perp operations
    builder
      .addCase(refreshAllBalancesAfterPerpOperation.pending, (state) => {
        console.log('🔄 Starting full balance refresh after perp operation');
      })
      .addCase(refreshAllBalancesAfterPerpOperation.fulfilled, (state, action) => {
        console.log('✅ Full balance refresh completed after perp operation');
        // Ensure computed values are updated with fresh data
        portfolioSlice.caseReducers.updateComputedValues(state);
      })
      .addCase(refreshAllBalancesAfterPerpOperation.rejected, (state, action) => {
        console.warn('⚠️ Full balance refresh failed after perp operation:', action.error.message);
      })

    // Handle comprehensive data refresh
    builder
      .addCase(refreshAllDataComprehensive.pending, (state) => {
        console.log('🔄 Starting comprehensive data refresh');
      })
      .addCase(refreshAllDataComprehensive.fulfilled, (state, action) => {
        console.log('✅ Comprehensive data refresh completed');
        // Ensure computed values are updated with fresh data
        portfolioSlice.caseReducers.updateComputedValues(state);
      })
      .addCase(refreshAllDataComprehensive.rejected, (state, action) => {
        console.warn('⚠️ Comprehensive data refresh failed:', action.error.message);
      });
  },
});

export const { 
  clearPortfolioData, 
  toggleTokenVisibility, 
  setTokenVisibility, 
  resetTokenVisibility, 
  updateComputedValues, 
  setPerpBalance, 
  setPerpBalanceLoading, 
  clearPerpBalance,
  invalidatePortfolioCache,
  markPerpOperationCompleted,
  handleAccountDeletion,
  // ✅ NEW: Withdrawal flow actions
  setWithdrawFlowState,
  setWithdrawFlowError,
  clearWithdrawFlowState,
  setWithdrawFlowProgress,
  // ✅ NEW: Deposit flow actions
  setDepositFlowState,
  setDepositFlowError,
  clearDepositFlowState,
  setDepositFlowProgress
} = portfolioSlice.actions;

export { 
  fetchHeliusPortfolio, 
  fetchBirdeyePortfolio, 
  fetchSolPrice, 
  fetchAllPortfolioData,
  loadHiddenTokens,
  saveHiddenTokens,
  toggleAndSaveTokenVisibility,
  refreshAllBalancesAfterPerpOperation,
  refreshAllDataComprehensive,
  refreshPerpBalance
};

export default portfolioSlice.reducer; 