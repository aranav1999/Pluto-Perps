import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useAuth } from '@/modules/wallet-providers';
import { 
  saveTokenToDatabase,
  fetchUserLaunchedTokens,
  addLaunchedToken,
  updateLaunchedToken,
  clearErrors,
  clearLaunchedTokens,
  LaunchedToken,
} from '@/shared/state/launchedTokens/reducer';
import { 
  selectLaunchedTokens,
  selectLaunchedTokensLoading,
  selectLaunchedTokensError,
  selectSavingToDb,
  selectSaveError,
  selectLaunchedTokenByAddress,
} from '@/shared/state/launchedTokens/selectors';
import { AppDispatch, RootState } from '@/shared/state/store';

/**
 * Hook for managing launched tokens with Redux state and database integration
 */
export function useLaunchedTokens() {
  const dispatch = useDispatch<AppDispatch>();
  const { wallet, solanaWallet } = useAuth();
  
  // Selectors
  const tokens = useSelector(selectLaunchedTokens);
  const loading = useSelector(selectLaunchedTokensLoading);
  const error = useSelector(selectLaunchedTokensError);
  const savingToDb = useSelector(selectSavingToDb);
  const saveError = useSelector(selectSaveError);

  // Get current user's wallet address
  const getCurrentUserAddress = useCallback(() => {
    return wallet?.publicKey || solanaWallet?.wallets?.[0]?.publicKey || null;
  }, [wallet, solanaWallet]);

  /**
   * Add a launched token to local state and save to database
   */
  const addAndSaveToken = useCallback(async (tokenData: Omit<LaunchedToken, 'creatorId'>) => {
    const userAddress = getCurrentUserAddress();
    if (!userAddress) {
      throw new Error('No wallet connected');
    }

    const fullTokenData: LaunchedToken = {
      ...tokenData,
      creatorId: userAddress,
      protocolType: tokenData.protocolType || 'pumpfun',
    };

    // Add to local state immediately
    dispatch(addLaunchedToken(fullTokenData));

    // Save to database
    try {
      const result = await dispatch(saveTokenToDatabase(fullTokenData)).unwrap();
      console.log('[useLaunchedTokens] Token saved to database:', result);
      return result;
    } catch (error) {
      console.error('[useLaunchedTokens] Failed to save token to database:', error);
      throw error;
    }
  }, [dispatch, getCurrentUserAddress]);

  /**
   * Handle a successful token launch from PumpFun
   */
  const handleTokenLaunched = useCallback(async (launchData: {
    mint: string;
    txSignature: string;
    metadataUri: string;
    tokenName: string;
    tokenSymbol: string;
    description?: string;
    twitter?: string;
    telegram?: string;
    website?: string;
    imageUri: string;
    solAmount: number;
  }) => {
    try {
      // Default values for PumpFun tokens
      const defaultTotalSupply = '1000000000'; // 1B tokens (typical PumpFun total supply)
      const estimatedPrice = launchData.solAmount / 1000000; // Rough estimate: SOL amount / tokens bought

      const tokenData: Omit<LaunchedToken, 'creatorId'> = {
        address: launchData.mint,
        name: launchData.tokenName,
        symbol: launchData.tokenSymbol,
        metadataURI: launchData.metadataUri,
        initialPrice: estimatedPrice,
        currentPrice: estimatedPrice,
        priceChange24h: 0,
        totalSupply: defaultTotalSupply,
        holders: 1, // Creator is the first holder
        protocolType: 'pumpfun',
        txSignature: launchData.txSignature,
        imageUri: launchData.imageUri,
        description: launchData.description,
        twitter: launchData.twitter,
        telegram: launchData.telegram,
        website: launchData.website,
      };

      return await addAndSaveToken(tokenData);
    } catch (error) {
      console.error('[useLaunchedTokens] Error handling token launch:', error);
      throw error;
    }
  }, [addAndSaveToken]);

  /**
   * Fetch user's launched tokens from the database
   */
  const fetchUserTokens = useCallback(async (userId?: string) => {
    const userAddress = userId || getCurrentUserAddress();
    if (!userAddress) {
      throw new Error('No user ID provided and no wallet connected');
    }

    try {
      const result = await dispatch(fetchUserLaunchedTokens(userAddress)).unwrap();
      return result;
    } catch (error) {
      console.error('[useLaunchedTokens] Failed to fetch user tokens:', error);
      throw error;
    }
  }, [dispatch, getCurrentUserAddress]);

  /**
   * Update a token in local state
   */
  const updateToken = useCallback((address: string, updates: Partial<LaunchedToken>) => {
    dispatch(updateLaunchedToken({ address, updates }));
  }, [dispatch]);

  /**
   * Get a specific token by address
   */
  const getTokenByAddress = useCallback((address: string) => {
    return useSelector((state: RootState) => selectLaunchedTokenByAddress(state, address));
  }, []);

  /**
   * Clear all errors
   */
  const clearAllErrors = useCallback(() => {
    dispatch(clearErrors());
  }, [dispatch]);

  /**
   * Clear all tokens (useful for logout)
   */
  const clearAllTokens = useCallback(() => {
    dispatch(clearLaunchedTokens());
  }, [dispatch]);

  return {
    // State
    tokens,
    loading,
    error,
    savingToDb,
    saveError,
    
    // Actions
    addAndSaveToken,
    handleTokenLaunched,
    fetchUserTokens,
    updateToken,
    getTokenByAddress,
    clearAllErrors,
    clearAllTokens,
    
    // Utils
    getCurrentUserAddress,
  };
} 