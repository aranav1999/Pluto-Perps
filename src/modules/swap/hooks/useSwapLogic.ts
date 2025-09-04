import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Alert, Linking } from 'react-native';
import { PublicKey, Transaction, VersionedTransaction } from '@solana/web3.js';
import { TransactionService } from '@/modules/wallet-providers/services/transaction/transactionService';
import { swapDataCache } from '@/shared/services/swapDataCache';
import { swapBalanceService } from '@/shared/services/swapBalanceService';
import { useToast } from '@/shared/contexts/ToastContext';
import { BirdeyePortfolioData } from '@/shared/state/portfolio/reducer';

import {
  TokenInfo,
  fetchTokenBalance,
  fetchTokenPrice,
  fetchTokenMetadata,
  ensureCompleteTokenInfo,
} from '@/modules/data-module';
import { TradeService } from '@/modules/swap/services/tradeService';
import { AnalyticsService } from '@/shared/services/analyticsService';
import { formatDisplayNumber } from '../components/SwapComponents';

// Debounce time for updating price-related values (in milliseconds)
const PRICE_UPDATE_DEBOUNCE = 500; // Reduced from 1000ms to 500ms for faster response
// Cooldown for external API calls only (not for cached price calculations)
const API_CALL_COOLDOWN_PERIOD = 5000; // 5 seconds for external API calls only

export interface SwapRouteParams {
  inputToken?: TokenInfo;
  outputToken?: TokenInfo;
  inputAmount?: string;
  shouldInitialize?: boolean;
}

export function useSwapLogic(
  routeParams: SwapRouteParams = {},
  userPublicKey: PublicKey | null,
  connected: boolean,
  signTransaction: (transaction: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>,
  navigation: any,
  analytics?: AnalyticsService,
  portfolioData?: BirdeyePortfolioData, // Portfolio data from Redux store
  onSwapSuccess?: (signature: string, inputToken: TokenInfo, outputToken: TokenInfo, inputAmount: string, outputAmount: string) => void
) {
  const { showToast } = useToast();
  // UI States
  const [inputValue, setInputValue] = useState(routeParams.inputAmount || '0');
  const [showSelectTokenModal, setShowSelectTokenModal] = useState(false);
  const [selectingWhichSide, setSelectingWhichSide] = useState<'input' | 'output'>('input');
  const [isCalculatingOutput, setIsCalculatingOutput] = useState(false);
  const [isInCooldown, setIsInCooldown] = useState(false);
  const [lastEstimateTime, setLastEstimateTime] = useState(0);
  const [hasInsufficientBalance, setHasInsufficientBalance] = useState(false);

  // Token States
  const [inputToken, setInputToken] = useState<TokenInfo | null>(null);
  const [outputToken, setOutputToken] = useState<TokenInfo | null>(null);
  const [tokensInitialized, setTokensInitialized] = useState(false);
  const [currentBalance, setCurrentBalance] = useState<number | null>(null);
  const [currentTokenPrice, setCurrentTokenPrice] = useState<number | null>(null);
  const [estimatedOutputAmount, setEstimatedOutputAmount] = useState<string>('');
  const [outputTokenUsdValue, setOutputTokenUsdValue] = useState('$0.00');

  // Transaction States
  const [loading, setLoading] = useState(false);
  const [resultMsg, setResultMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [solscanTxSig, setSolscanTxSig] = useState('');

  // Refs
  const isMounted = useRef(true);
  const [pendingTokenOps, setPendingTokenOps] = useState<{ input: boolean, output: boolean }>({ input: false, output: false });
  
  // Caching refs to prevent unnecessary state updates
  const currentPriceRef = useRef<number | null>(null);
  const lastCalculatedPriceRef = useRef<{
    inputAmount: string;
    inputPrice: number | null;
    outputAmount: string;
    outputPrice: number | null;
  }>({
    inputAmount: '',
    inputPrice: null,
    outputAmount: '',
    outputPrice: null
  });
  
  // Debounce timer refs
  const priceUpdateTimer = useRef<NodeJS.Timeout | null>(null);
  const estimateSwapTimer = useRef<NodeJS.Timeout | null>(null);
  
  // Refs for preventing redundant fetches
  const hasInitialFetchRun = useRef(false);
  const currentTokenKey = useRef<string>('');

  // Cleanup on unmount
  useEffect(() => {
    isMounted.current = true;
    return () => {
      console.log('[SwapScreen] Component unmounting, cleaning up');
      isMounted.current = false;
      setPendingTokenOps({ input: false, output: false });
      
      // Clear any pending timers
      if (priceUpdateTimer.current) {
        clearTimeout(priceUpdateTimer.current);
      }
      if (estimateSwapTimer.current) {
        clearTimeout(estimateSwapTimer.current);
      }
    };
  }, []);

  // Initialize tokens with details - now using cache for instant loading
  const initializeTokens = useCallback(async () => {
    // Don't initialize if already initializing or completed
    if (!isMounted.current || (pendingTokenOps.input && pendingTokenOps.output)) {
      return;
    }

    try {
      console.log('[SwapScreen] Initializing tokens...', routeParams);

      let initialInputToken: TokenInfo | null = null;
      let initialOutputToken: TokenInfo | null = null;

      // Try to get tokens from cache first for instant loading
      if (routeParams.inputToken && routeParams.inputToken.address) {
        console.log('[SwapScreen] Using input token from route params:', routeParams.inputToken);
        initialInputToken = swapDataCache.getTokenMetadata(routeParams.inputToken.address);
        if (!initialInputToken) {
          // Not in cache, fetch it
          initialInputToken = await fetchTokenMetadata(routeParams.inputToken.address);
          if (initialInputToken) {
            swapDataCache.cacheTokenData(initialInputToken.address, initialInputToken);
          }
        }
      } else {
        // Try to get SOL from cache first
        initialInputToken = swapDataCache.getDefaultInputToken();
        if (!initialInputToken) {
          // Cache not ready, fetch SOL
          console.log('[SwapScreen] Cache not ready, fetching SOL token...');
          setPendingTokenOps({ input: true, output: false });
          try {
            initialInputToken = await fetchTokenMetadata('So11111111111111111111111111111111111111112');
          } catch (err) {
            console.error('[SwapScreen] Error fetching SOL token:', err);
            initialInputToken = await fetchTokenMetadata('So11111111111111111111111111111111111111112');
          }
        } else {
          console.log('[SwapScreen] Using cached SOL token - instant load!');
        }
      }

      // Try to get output token from cache
      if (routeParams.outputToken && routeParams.outputToken.address) {
        console.log('[SwapScreen] Using output token from route params:', routeParams.outputToken);
        initialOutputToken = swapDataCache.getTokenMetadata(routeParams.outputToken.address);
        if (!initialOutputToken) {
          // Not in cache, fetch it
          initialOutputToken = await fetchTokenMetadata(routeParams.outputToken.address);
          if (initialOutputToken) {
            swapDataCache.cacheTokenData(initialOutputToken.address, initialOutputToken);
          }
        }
      } else {
        // Try to get SEND from cache first
        initialOutputToken = swapDataCache.getDefaultOutputToken();
        if (!initialOutputToken) {
          // Cache not ready, fetch SEND
          console.log('[SwapScreen] Cache not ready, fetching SEND token...');
          setPendingTokenOps({ input: false, output: true });
          try {
            initialOutputToken = await fetchTokenMetadata('SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa');
          } catch (err) {
            console.error('[SwapScreen] Error fetching SEND token:', err);
            initialOutputToken = await fetchTokenMetadata('SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa');
          }
        } else {
          console.log('[SwapScreen] Using cached SEND token - instant load!');
        }
      }

      // Handle case where token fetching fails
      if (!initialInputToken || !initialOutputToken) {
        console.error('[SwapScreen] Failed to initialize tokens after multiple attempts');
        setErrorMsg('Failed to load token information. Please try again.');
        setPendingTokenOps({ input: false, output: false });
        return;
      }

      if (isMounted.current) {
        // Set the tokens
        setInputToken(initialInputToken);
        setOutputToken(initialOutputToken);
        setPendingTokenOps({ input: false, output: false });
        setTokensInitialized(true);

        // If route provided an amount, set it
        if (routeParams.inputAmount) {
          console.log('[SwapScreen] Setting input amount from route:', routeParams.inputAmount);
          setInputValue(routeParams.inputAmount);
        }

        // Try to get cached price and balance first for instant loading
        if (initialInputToken) {
          const cachedPrice = swapDataCache.getTokenPrice(initialInputToken.address);
          if (cachedPrice !== null) {
            console.log(`[SwapScreen] Using cached price for ${initialInputToken.symbol}: $${cachedPrice}`);
            setCurrentTokenPrice(cachedPrice);
            currentPriceRef.current = cachedPrice;
          }

          // Get cached balance for connected users
          if (userPublicKey && connected) {
            const cachedBalance = swapDataCache.getUserBalance(userPublicKey.toString(), initialInputToken.address);
            if (cachedBalance !== null) {
              console.log(`[SwapScreen] Using cached balance for ${initialInputToken.symbol}: ${cachedBalance}`);
              setCurrentBalance(cachedBalance);
            } else {
              // No cached balance, fetch it and cache
              try {
                const balance = await fetchBalance(initialInputToken, false); // Use our new function with portfolio lookup
                if (isMounted.current && balance !== null) {
                  // Don't need to set currentBalance here as fetchBalance already does it
                  swapDataCache.cacheUserBalance(userPublicKey.toString(), initialInputToken.address, balance);
                }
              } catch (error) {
                console.warn('[SwapScreen] Failed to fetch balance:', error);
              }
            }
          }

          // Fetch prices for both tokens for conversion rate calculation
          const pricePromises = [];
          
          // Fetch input token price if not cached
          if (cachedPrice === null) {
            pricePromises.push(
              fetchTokenPrice(initialInputToken).then(price => {
                if (isMounted.current && price !== null) {
                  setCurrentTokenPrice(price);
                  currentPriceRef.current = price;
                  swapDataCache.cacheTokenData(initialInputToken.address, initialInputToken, price);
                  console.log(`[SwapScreen] Fetched and cached input token price: ${initialInputToken.symbol} = $${price}`);
                }
                return price;
              }).catch(error => {
                console.warn('[SwapScreen] Failed to fetch input token price:', error);
                return null;
              })
            );
          }
          
          // Also fetch output token price for conversion rate
          if (initialOutputToken) {
            const cachedOutputPrice = swapDataCache.getTokenPrice(initialOutputToken.address);
            if (cachedOutputPrice === null) {
              pricePromises.push(
                fetchTokenPrice(initialOutputToken).then(price => {
                  if (isMounted.current && price !== null) {
                    swapDataCache.cacheTokenData(initialOutputToken.address, initialOutputToken, price);
                    console.log(`[SwapScreen] Fetched and cached output token price: ${initialOutputToken.symbol} = $${price}`);
                  }
                  return price;
                }).catch(error => {
                  console.warn('[SwapScreen] Failed to fetch output token price:', error);
                  return null;
                })
              );
            }
          }
          
          // Execute price fetches if needed
          if (pricePromises.length > 0) {
            Promise.allSettled(pricePromises).then(() => {
              console.log('[SwapScreen] Initial token price fetching completed');
            });
          }
        }
      }
    } catch (error) {
      console.error('[SwapScreen] Error initializing tokens:', error);
      setPendingTokenOps({ input: false, output: false });
    }
  }, [userPublicKey, routeParams, setPendingTokenOps, connected]);

  // Helper function to get token balance from portfolio data
  const getBalanceFromPortfolio = useCallback((token: TokenInfo): number | null => {
    console.log(`[SwapScreen] 🔍 Looking for ${token.symbol} (${token.address}) in portfolio data...`);
    
    if (!portfolioData?.tokens || !Array.isArray(portfolioData.tokens)) {
      console.log(`[SwapScreen] ❌ No portfolio data available:`, { 
        hasPortfolioData: !!portfolioData, 
        hasTokens: !!portfolioData?.tokens, 
        isArray: Array.isArray(portfolioData?.tokens),
        tokensLength: portfolioData?.tokens?.length 
      });
      return null;
    }

    console.log(`[SwapScreen] 📋 Portfolio has ${portfolioData.tokens.length} tokens:`, 
      portfolioData.tokens.map((t: any) => `${t.symbol}(${t.address})`).slice(0, 5)
    );

    // Find the token in portfolio data by address
    const portfolioToken = portfolioData.tokens.find((portfolioToken: any) => {
      // Handle SOL address normalization
      const tokenAddress = token.address === 'So11111111111111111111111111111111111111112' ||
                           token.symbol === 'SOL' ? 'So11111111111111111111111111111111111111112' : token.address;
      const portfolioAddress = portfolioToken.address === 'So11111111111111111111111111111111111111112' ||
                               portfolioToken.symbol === 'SOL' ? 'So11111111111111111111111111111111111111112' : portfolioToken.address;
      
      const matches = portfolioAddress === tokenAddress || 
                     (portfolioToken.symbol === token.symbol && portfolioToken.symbol === 'SOL');
      
      if (matches) {
        console.log(`[SwapScreen] ✅ Match found: ${portfolioToken.symbol} (${portfolioToken.address}) = ${token.symbol} (${token.address})`);
      }
      
      return matches;
    });

    if (portfolioToken) {
      const balance = parseFloat(portfolioToken.balance || '0');
      console.log(`[SwapScreen] 🎯 Found ${token.symbol} balance in portfolio: ${balance}`);
      return balance;
    }

    console.log(`[SwapScreen] ❌ ${token.symbol} (${token.address}) not found in portfolio data`);
    return null;
  }, [portfolioData]);

  // ✅ OPTIMIZED: Fast balance fetching using portfolio data first, then cached data, then API calls
  const fetchBalance = useCallback(async (tokenToUse?: TokenInfo | null, forceRefresh: boolean = false) => {
    if (!connected || !userPublicKey) {
      console.log("[SwapScreen] No wallet connected, cannot fetch balance");
      return null;
    }

    const tokenForBalance = tokenToUse || inputToken;

    // Cannot fetch balance if token is null
    if (!tokenForBalance) {
      console.log("[SwapScreen] No token provided, cannot fetch balance");
      return null;
    }

    console.log(`[SwapScreen] 🔍 fetchBalance called for ${tokenForBalance.symbol} (forceRefresh: ${forceRefresh})`);

    try {
      // ✅ PRIORITY 1: Use portfolio data from Redux (fastest, no API calls)
      if (!forceRefresh) {
        const portfolioBalance = getBalanceFromPortfolio(tokenForBalance);
        if (portfolioBalance !== null) {
          console.log(`[SwapScreen] ⚡ PORTFOLIO: Using portfolio balance for ${tokenForBalance.symbol}: ${portfolioBalance}`);
          if (isMounted.current) {
            setCurrentBalance(portfolioBalance);
          }
          return portfolioBalance;
        }
      }

      // ✅ PRIORITY 2: Use cached balance service data (fast, no API calls)
      if (!forceRefresh) {
        const cachedBalance = swapBalanceService.getTokenBalance(tokenForBalance);
        
        if (cachedBalance !== null) {
          console.log(`[SwapScreen] ⚡ CACHE: Using cached balance for ${tokenForBalance.symbol}: ${cachedBalance}`);
          if (isMounted.current) {
            setCurrentBalance(cachedBalance);
          }
          return cachedBalance;
        }
      }

      // ✅ FALLBACK: Only make API calls if forceRefresh is true or no cached data
      console.log(`[SwapScreen] Making API call for ${tokenForBalance.symbol} balance (forceRefresh: ${forceRefresh})`);
      
      // Check swapDataCache first
      const cachedBalance = swapDataCache.getUserBalance(userPublicKey.toString(), tokenForBalance.address);
      if (cachedBalance !== null && cachedBalance >= 0 && !forceRefresh) {
        console.log(`[SwapScreen] Using swapDataCache balance for ${tokenForBalance.symbol}: ${cachedBalance}`);
        if (isMounted.current) {
          setCurrentBalance(cachedBalance);
        }
        return cachedBalance;
      }

      // Make actual API call (with reduced retries for speed)
      let balance = null;
      let lastError = null;
      
      // ✅ OPTIMIZED: Reduced retries from 3 to 2 for faster failure handling
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          balance = await fetchTokenBalance(userPublicKey, tokenForBalance);
          if (balance !== null && balance >= 0) {
            break; // Success, exit retry loop
          }
        } catch (error) {
          lastError = error;
          console.warn(`[SwapScreen] Balance fetch attempt ${attempt} failed:`, error);
          if (attempt < 2) {
            // ✅ OPTIMIZED: Reduced retry delay from 1000ms to 500ms
            await new Promise(resolve => setTimeout(resolve, 500 * attempt));
          }
        }
      }

      // Handle balance result
      if (balance !== null && balance >= 0) {
        console.log(`[SwapScreen] Token balance fetched for ${tokenForBalance.symbol}: ${balance}`);
        
        // Cache the successful result
        swapDataCache.cacheUserBalance(userPublicKey.toString(), tokenForBalance.address, balance);
        
        // Update state if component is still mounted
        if (isMounted.current) {
          setCurrentBalance(balance);
        }
        return balance;
      } else {
        throw lastError || new Error('Failed to fetch balance after retries');
      }
      
    } catch (err) {
      console.error('[SwapScreen] Error fetching balance after retries:', err);
      
      // Fallback to any cached balance available
      const fallbackBalance = swapDataCache.getUserBalance(userPublicKey.toString(), tokenForBalance.address);
      if (fallbackBalance !== null && fallbackBalance >= 0) {
        console.log(`[SwapScreen] Using fallback cached balance: ${fallbackBalance}`);
        if (isMounted.current) {
          setCurrentBalance(fallbackBalance);
        }
        return fallbackBalance;
      }
      
      // Set to 0 for failed fetches
      if (isMounted.current) {
        setCurrentBalance(0);
        console.log(`[SwapScreen] Setting balance to 0 for ${tokenForBalance.symbol} - user may not have this token`);
      }
    }
    return 0; // Return 0 instead of null for failed fetches
  }, [connected, userPublicKey, inputToken, getBalanceFromPortfolio]);

  // Fetch token price
  const getTokenPrice = useCallback(async (tokenToUse?: TokenInfo | null): Promise<number | null> => {
    const tokenForPrice = tokenToUse || inputToken;

    // Cannot fetch price if token is null
    if (!tokenForPrice) {
      console.log("[SwapScreen] No token provided, cannot fetch price");
      return null;
    }

    try {
      const price = await fetchTokenPrice(tokenForPrice);
      
      if (isMounted.current && price !== null) {
        console.log(`[SwapScreen] Token price fetched for ${tokenForPrice.symbol}: ${price}`);
        
        // Cache the price for future use
        swapDataCache.cacheTokenData(tokenForPrice.address, tokenForPrice, price);
        
        // Only update state if it's the input token and the price actually changed
        if (tokenForPrice === inputToken && price !== currentPriceRef.current) {
          // Clear any pending price update timer
          if (priceUpdateTimer.current) {
            clearTimeout(priceUpdateTimer.current);
          }
          
          // Update price with optimized debounce for faster response
          priceUpdateTimer.current = setTimeout(() => {
            if (isMounted.current) {
              setCurrentTokenPrice(price);
              currentPriceRef.current = price;
            }
          }, PRICE_UPDATE_DEBOUNCE);
        }
        
        // Trigger conversion rate update whenever any token price is fetched
        setTimeout(() => {
          if (isMounted.current) {
            triggerConversionRateUpdate();
          }
        }, PRICE_UPDATE_DEBOUNCE + 100);
        
        return price;
      }
    } catch (err) {
      console.error('[SwapScreen] Error fetching token price:', err);
      if (isMounted.current) {
        if (tokenForPrice === inputToken) {
          setCurrentTokenPrice(null);
          currentPriceRef.current = null;
        }
      }
    }
    return null;
  }, [inputToken, triggerConversionRateUpdate]);

  // Calculate USD value for a given token amount
  const calculateUsdValue = useCallback((amount: string, tokenPrice: number | null) => {
    // Add better error handling for invalid inputs
    if (!tokenPrice || tokenPrice <= 0 || !amount || isNaN(parseFloat(amount))) {
      return '$0.00';
    }

    try {
      const numericAmount = parseFloat(amount);
      const usdValue = numericAmount * tokenPrice;

      // Format based on value size
      if (usdValue >= 1000000) {
        return `$${(usdValue / 1000000).toFixed(2)}M`;
      } else if (usdValue >= 1000) {
        return `$${(usdValue / 1000).toFixed(2)}K`;
      } else {
        return `$${formatDisplayNumber(usdValue)}`;
      }
    } catch (error) {
      console.error('Error calculating USD value:', error);
      return '$0.00';
    }
  }, []);

  // Handle cooldown completion - now only for API calls
  const handleCooldownComplete = useCallback(() => {
    console.log('[SwapScreen] API cooldown completed (5s), ready for new price fetches');
    setIsInCooldown(false);
    setLastEstimateTime(0); // Reset last estimate time to allow immediate API fetch
  }, []);

  // Estimate the output amount based on input - optimized for immediate response
  const estimateSwap = useCallback(async () => {
    if (!connected || parseFloat(inputValue) <= 0 || !inputToken || !outputToken) {
      // Reset values when conditions aren't met
      if (estimatedOutputAmount !== '0') {
        setEstimatedOutputAmount('0');
      }
      if (outputTokenUsdValue !== '$0.00') {
        setOutputTokenUsdValue('$0.00');
      }
      setIsCalculatingOutput(false);
      setIsInCooldown(false);
      return;
    }

    // Check if we need to recalculate based on cached values
    const shouldRecalculate = 
      inputValue !== lastCalculatedPriceRef.current.inputAmount ||
      currentPriceRef.current !== lastCalculatedPriceRef.current.inputPrice;
    
    if (!shouldRecalculate) {
      return; // Skip calculation if nothing has changed
    }

    // Get current prices - use cached if available, or fetch if needed
    let inputPrice = currentPriceRef.current;
    let outputPrice: number | null = null;

    // Try to get output token price from a cache or fetch it
    try {
      outputPrice = await getTokenPrice(outputToken);
    } catch (error) {
      console.error('[SwapScreen] Error fetching output token price:', error);
    }

    // If we have both prices, calculate immediately without cooldown
    if (inputPrice && outputPrice) {
      try {
        const inputValueNum = parseFloat(inputValue);

        // Calculate USD value
        const inputValueUsd = inputValueNum * inputPrice;

        // Calculate output amount based on equivalent USD value (minus simulated 0.3% fee)
        const estimatedOutput = (inputValueUsd / outputPrice) * 0.997;

        // Format the number properly based on token decimals
        const formattedOutput = estimatedOutput.toFixed(outputToken.decimals <= 6 ? outputToken.decimals : 6);
        const formattedUsdValue = calculateUsdValue(formattedOutput, outputPrice);

        // Update state immediately
        setEstimatedOutputAmount(formattedOutput);
        setOutputTokenUsdValue(formattedUsdValue);

        // Update the cache
        lastCalculatedPriceRef.current = {
          inputAmount: inputValue,
          inputPrice,
          outputAmount: formattedOutput,
          outputPrice
        };

        console.log(`[SwapScreen] Immediate estimate: ${inputValueNum} ${inputToken.symbol} (${inputPrice} USD) → ${estimatedOutput} ${outputToken.symbol} (${outputPrice} USD)`);
        
        setIsCalculatingOutput(false);
        setIsInCooldown(false);
        return;
      } catch (error) {
        console.error('[SwapScreen] Error during immediate calculation:', error);
      }
    }

    // If we don't have cached prices, need to fetch them with API cooldown
    const now = Date.now();
    const timeSinceLastEstimate = now - lastEstimateTime;
    const cooldownPeriod = API_CALL_COOLDOWN_PERIOD; // 5 seconds for external API calls only

    if (timeSinceLastEstimate < cooldownPeriod && lastEstimateTime > 0) {
      console.log(`[SwapScreen] In API cooldown for price fetching, ${Math.ceil((cooldownPeriod - timeSinceLastEstimate) / 1000)}s remaining`);
      setIsInCooldown(true);
      return;
    }

    try {
      // Clear any pending estimate
      if (estimateSwapTimer.current) {
        clearTimeout(estimateSwapTimer.current);
      }
      
      // Set the last estimate time for API calls only
      setLastEstimateTime(now);
      setIsInCooldown(false);
      
      // Short debounce for API calls
      estimateSwapTimer.current = setTimeout(async () => {
        if (!isMounted.current) return;
        
        // Set loading state for API calls
        setIsCalculatingOutput(true);
        
        // Failsafe: Clear loading state after 10 seconds if it gets stuck
        const failsafeTimer = setTimeout(() => {
          if (isMounted.current) {
            console.log('[SwapScreen] Failsafe: Clearing stuck loading state');
            setIsCalculatingOutput(false);
            setIsInCooldown(false);
          }
        }, 10000);
        
        try {
          // Fetch both prices if needed
          const [fetchedInputPrice, fetchedOutputPrice] = await Promise.all([
            inputPrice ? Promise.resolve(inputPrice) : getTokenPrice(inputToken),
            outputPrice ? Promise.resolve(outputPrice) : getTokenPrice(outputToken)
          ]);

          if (fetchedInputPrice && fetchedOutputPrice && isMounted.current) {
            const inputValueNum = parseFloat(inputValue);

            // Calculate USD value
            const inputValueUsd = inputValueNum * fetchedInputPrice;

            // Calculate output amount based on equivalent USD value (minus simulated 0.3% fee)
            const estimatedOutput = (inputValueUsd / fetchedOutputPrice) * 0.997;

            // Format the number properly based on token decimals
            const formattedOutput = estimatedOutput.toFixed(outputToken.decimals <= 6 ? outputToken.decimals : 6);
            const formattedUsdValue = calculateUsdValue(formattedOutput, fetchedOutputPrice);

            // Update state
            setEstimatedOutputAmount(formattedOutput);
            setOutputTokenUsdValue(formattedUsdValue);

            // Update the cache
            lastCalculatedPriceRef.current = {
              inputAmount: inputValue,
              inputPrice: fetchedInputPrice,
              outputAmount: formattedOutput,
              outputPrice: fetchedOutputPrice
            };

            console.log(`[SwapScreen] API-fetched estimate: ${inputValueNum} ${inputToken.symbol} (${fetchedInputPrice} USD) → ${estimatedOutput} ${outputToken.symbol} (${fetchedOutputPrice} USD)`);
          }
        } catch (error) {
          console.error('[SwapScreen] Error during API estimation:', error);
          // Ensure loading state is cleared on error
          clearTimeout(failsafeTimer);
          if (isMounted.current) {
            setIsCalculatingOutput(false);
            setIsInCooldown(false);
          }
        }
        
                  // Clear loading state and failsafe timer
          clearTimeout(failsafeTimer);
          if (isMounted.current) {
            setIsCalculatingOutput(false);
          }
          
          // Start cooldown period only for API calls
          setTimeout(() => {
            if (isMounted.current) {
              setIsInCooldown(true);
            }
          }, 100);
      }, 50); // Very short debounce for API calls
    } catch (error) {
      console.error('[SwapScreen] Error estimating swap:', error);
      setIsCalculatingOutput(false);
    }
  }, [connected, inputValue, getTokenPrice, inputToken, outputToken, outputTokenUsdValue, estimatedOutputAmount, calculateUsdValue]);

  // Handle token selection
  const handleTokenSelected = useCallback(async (token: TokenInfo) => {
    if (!isMounted.current) return;

    try {
      console.log(`[SwapScreen] Token selected: ${token.symbol || 'Unknown'}`);

      // Track token selection
      analytics?.trackTokenSelected(
        selectingWhichSide,
        token.symbol || 'Unknown',
        token.address,
        userPublicKey?.toBase58()
      );

      // Mark token operation as pending
      if (selectingWhichSide === 'input') {
        setPendingTokenOps(prev => ({ ...prev, input: true }));
      } else {
        setPendingTokenOps(prev => ({ ...prev, output: true }));
      }

      // Cancel any pending price updates and estimate calculations
      if (priceUpdateTimer.current) {
        clearTimeout(priceUpdateTimer.current);
        priceUpdateTimer.current = null;
      }
      
      if (estimateSwapTimer.current) {
        clearTimeout(estimateSwapTimer.current);
        estimateSwapTimer.current = null;
      }

      // Ensure we have complete token info - add timeout protection
      let completeToken: TokenInfo | null = null;
      
      // Set up a timeout promise that will resolve after 8 seconds
      const timeoutPromise = new Promise<TokenInfo>(resolve => {
        setTimeout(() => {
          console.log(`[SwapScreen] Token fetch timeout for ${token.symbol}, using available data`);
          resolve(token); // Return original token on timeout
        }, 8000);
      });
      
      // Race the token fetch against the timeout
      try {
        completeToken = await Promise.race([
          ensureCompleteTokenInfo(token),
          timeoutPromise
        ]);
      } catch (error) {
        console.error('[SwapScreen] Error fetching complete token info:', error);
        completeToken = token; // Use original token as fallback
      }

      if (!isMounted.current) return;
      
      // Safely proceed with either complete token or original token
      if (!completeToken) {
        throw new Error('Failed to get token information');
      }

      if (selectingWhichSide === 'input') {
        console.log('[SwapScreen] Input token changed to', completeToken.symbol);

        // Update input token state immediately
        setInputToken(completeToken);
        setPendingTokenOps(prev => ({ ...prev, input: false }));

        // Cache this token for future use
        swapDataCache.cacheTokenData(completeToken.address, completeToken);

        // Reset input value and check cache first
        setInputValue('0');
        
        // Try to get cached data first
        const cachedPrice = swapDataCache.getTokenPrice(completeToken.address);
        if (cachedPrice !== null) {
          setCurrentTokenPrice(cachedPrice);
          currentPriceRef.current = cachedPrice;
        } else {
          setCurrentTokenPrice(null);
          currentPriceRef.current = null;
        }

        const cachedBalance = userPublicKey && connected ? 
          swapDataCache.getUserBalance(userPublicKey.toString(), completeToken.address) : null;
        if (cachedBalance !== null) {
          setCurrentBalance(cachedBalance);
        } else {
          setCurrentBalance(null);
        }

        // Show the modal as closed immediately
        setShowSelectTokenModal(false);

        // Fetch balance and price for new token with small delay to allow UI to update
        setTimeout(async () => {
          if (isMounted.current && userPublicKey) {
            try {
              // ✅ Always fetch balance (portfolio first, then cache, then API) when input token changes
              if (userPublicKey && connected) {
                const newBalance = await fetchBalance(completeToken, false); // Always try portfolio first
                if (!isMounted.current) return;
                
                if (newBalance !== null && newBalance >= 0) {
                  // Cache the balance
                  swapDataCache.cacheUserBalance(userPublicKey.toString(), completeToken.address, newBalance);
                  console.log(`[SwapScreen] Updated balance for ${completeToken.symbol}: ${newBalance}`);
                }
              }
              
              // Always ensure we have prices for conversion rate calculation
              const pricePromises = [];
              
              // Fetch input token price if not cached
              if (cachedPrice === null) {
                pricePromises.push(
                  getTokenPrice(completeToken).then(price => {
                    if (price !== null && isMounted.current) {
                      currentPriceRef.current = price;
                      swapDataCache.cacheTokenData(completeToken.address, completeToken, price);
                      
                      // Update price state with debounce
                      priceUpdateTimer.current = setTimeout(() => {
                        if (isMounted.current) {
                          setCurrentTokenPrice(price);
                        }
                      }, PRICE_UPDATE_DEBOUNCE / 2);
                    }
                    return price;
                  })
                );
              }
              
              // Also fetch output token price if we have an output token (for conversion rate)
              if (outputToken) {
                const cachedOutputPrice = swapDataCache.getTokenPrice(outputToken.address);
                if (cachedOutputPrice === null) {
                  pricePromises.push(
                    getTokenPrice(outputToken).then(price => {
                      if (price !== null && isMounted.current) {
                        swapDataCache.cacheTokenData(outputToken.address, outputToken, price);
                        console.log(`[SwapScreen] Cached output token price for conversion rate: ${outputToken.symbol} = $${price}`);
                      }
                      return price;
                    })
                  );
                }
              }
              
              // Wait for all price fetches to complete
              if (pricePromises.length > 0) {
                await Promise.allSettled(pricePromises);
              }
              
              // Trigger output calculation if we have input amount
              if (parseFloat(inputValue) > 0) {
                setTimeout(() => {
                  if (isMounted.current) {
                    estimateSwap();
                  }
                }, 300);
              }
            } catch (error) {
              console.error('[SwapScreen] Error during token change updates:', error);
              
              // Clean up and set some default values to prevent UI being stuck
              if (isMounted.current) {
                setCurrentBalance(0);
                if (currentPriceRef.current === null) {
                  setCurrentTokenPrice(0);
                }
              }
            }
          }
        }, 200);
      } else {
        console.log('[SwapScreen] Output token changed to', completeToken.symbol);
        
        // Update output token state
        setOutputToken(completeToken);
        setPendingTokenOps(prev => ({ ...prev, output: false }));

        // Cache this token for future use
        swapDataCache.cacheTokenData(completeToken.address, completeToken);

        // Close the modal immediately
        setShowSelectTokenModal(false);
        
        // Reset estimated output and clear any loading states
        setEstimatedOutputAmount('');
        setOutputTokenUsdValue('$0.00');
        setIsCalculatingOutput(false);
        setIsInCooldown(false);
        
        // Clear the price calculation cache to force recalculation
        lastCalculatedPriceRef.current = {
          inputAmount: '',
          inputPrice: null,
          outputAmount: '',
          outputPrice: null
        };
        
        // Fetch output token price immediately for conversion rate calculation
        setTimeout(async () => {
          if (isMounted.current) {
            try {
              // Fetch prices for both tokens to ensure conversion rate works
              const pricePromises = [
                // Always fetch output token price
                getTokenPrice(completeToken).then(price => {
                  if (price !== null) {
                    swapDataCache.cacheTokenData(completeToken.address, completeToken, price);
                    console.log(`[SwapScreen] Cached output token price for ${completeToken.symbol}: $${price}`);
                  }
                  return price;
                }),
                // Also ensure input token price is available
                inputToken ? getTokenPrice(inputToken).then(price => {
                  if (price !== null && !swapDataCache.getTokenPrice(inputToken.address)) {
                    swapDataCache.cacheTokenData(inputToken.address, inputToken, price);
                    console.log(`[SwapScreen] Ensured input token price for ${inputToken.symbol}: $${price}`);
                  }
                  return price;
                }) : Promise.resolve(null)
              ];
              
              // Wait for both prices to be fetched
              await Promise.allSettled(pricePromises);
              
              // Also trigger estimation if there's an input amount
              if (inputToken && parseFloat(inputValue) > 0) {
                console.log('[SwapScreen] Triggering estimation for new output token:', completeToken.symbol);
                await estimateSwap();
              }
            } catch (error) {
              console.error('[SwapScreen] Error fetching token prices or estimating swap:', error);
              if (isMounted.current) {
                setIsCalculatingOutput(false);
                setIsInCooldown(false);
              }
            }
          }
        }, 200); // Reduced delay for faster response
      }
    } catch (error) {
      console.error('[SwapScreen] Error selecting token:', error);
      // Reset pending flags
      if (selectingWhichSide === 'input') {
        setPendingTokenOps(prev => ({ ...prev, input: false }));
      } else {
        setPendingTokenOps(prev => ({ ...prev, output: false }));
      }

      if (isMounted.current) {
        setErrorMsg('Failed to load token information');
        setTimeout(() => isMounted.current && setErrorMsg(''), 3000);
        // Always close the modal even on error
        setShowSelectTokenModal(false);
      }
    }
  }, [selectingWhichSide, fetchBalance, getTokenPrice, userPublicKey, estimateSwap, inputValue, inputToken]);

  // Enhanced MAX button with always-fresh balance
  const handleMaxButtonClick = useCallback(async () => {
    console.log("[SwapScreen] MAX button clicked, current balance:", currentBalance);

    if (isMounted.current) {
      setErrorMsg(''); // Clear any existing error messages
    }

    // Validate wallet connection
    if (!connected || !userPublicKey || !inputToken) {
      if (isMounted.current) {
        showToast("Wallet not connected. Please connect your wallet to view your balance.", true);
      }
      return;
    }

    // ✅ Always fetch fresh balance for MAX button to ensure accuracy

    try {
      // Force refresh balance for MAX button
      const freshBalance = await fetchBalance(inputToken, true);


      // ✅ Handle the balance result
      if (freshBalance !== null && freshBalance >= 0) {
        console.log("[SwapScreen] Fresh balance fetched for MAX:", freshBalance);
        
        if (freshBalance === 0) {
          // User has no balance for this token
          if (isMounted.current) {
            showToast(`You don't have any ${inputToken.symbol} in your wallet.`, true);
          }
          return;
        }
        
        // Calculate max usable amount
        let maxAmount = freshBalance;
        
        // ✅ Smart fee buffer calculation - only reserve fees when actually needed
        if (inputToken?.symbol === 'SOL' || inputToken?.symbol === 'Solana' || 
            inputToken?.address === 'So11111111111111111111111111111111111111112') {
          // For SOL, leave adequate buffer for transaction fees
          const feeBuffer = Math.max(0.01, freshBalance * 0.001); // At least 0.01 SOL or 0.1% of balance
          maxAmount = Math.max(0, freshBalance - feeBuffer);
        } else {
          // ✅ FIXED: For non-SOL tokens, use 100% - no buffer needed since fees are paid in SOL
          // Jupiter swaps pay fees in SOL, not the input token, so we can use the full balance
          maxAmount = freshBalance;
        }
        
        if (maxAmount <= 0) {
          if (isMounted.current) {
            showToast(`Insufficient ${inputToken.symbol} balance after accounting for transaction fees.`, true);
          }
          return;
        }
        
        // ✅ Set the max amount with proper formatting
        const formattedMaxAmount = parseFloat(maxAmount.toFixed(inputToken.decimals || 6));
        setInputValue(String(formattedMaxAmount));
        
        // Track MAX button press with actual amount
        analytics?.trackAmountEntered(
          String(formattedMaxAmount),
          inputToken.symbol,
          'max',
          userPublicKey.toBase58()
        );
        
      } else {
        // Balance fetch failed or returned null
        if (isMounted.current) {
          showToast(`Unable to fetch your ${inputToken.symbol} balance. Please check your connection and try again.`, true);
        }
      }
      
    } catch (error) {
      console.error("[SwapScreen] Error in MAX button handler:", error);
      if (isMounted.current) {
        showToast(`Failed to get your ${inputToken?.symbol || 'token'} balance. Please try again.`, true);
      }
    }
  }, [fetchBalance, inputToken, userPublicKey, connected, analytics]);

  // Calculate conversion rate - always show market rate based on token prices
  const getConversionRate = useCallback(() => {
    if (!inputToken || !outputToken) {
      return `1 ${inputToken?.symbol || 'token'} = 0 ${outputToken?.symbol || 'token'}`;
    }

    // Try to get cached prices first for immediate display
    const inputPrice = swapDataCache.getTokenPrice(inputToken.address) || currentPriceRef.current;
    let outputPrice = swapDataCache.getTokenPrice(outputToken.address);

    // If we have both prices, calculate market conversion rate
    if (inputPrice && outputPrice && inputPrice > 0 && outputPrice > 0) {
      const marketRate = inputPrice / outputPrice;
      return `1 ${inputToken.symbol} = ${formatDisplayNumber(marketRate)} ${outputToken.symbol}`;
    }

    // Fallback: if we have input amount and estimated output, use that for the rate
    if (estimatedOutputAmount && parseFloat(inputValue || '0') > 0) {
      const inputAmt = parseFloat(inputValue);
      const outputAmt = parseFloat(estimatedOutputAmount);
      if (inputAmt > 0 && outputAmt > 0) {
        const rate = outputAmt / inputAmt;
        return `1 ${inputToken.symbol} = ${formatDisplayNumber(rate)} ${outputToken.symbol}`;
      }
    }

    // Trigger price fetch for missing prices (non-blocking)
    if (!inputPrice || !outputPrice) {
      setTimeout(() => {
        if (!inputPrice && inputToken) {
          console.log(`[SwapScreen] Fetching missing input token price for ${inputToken.symbol}`);
          getTokenPrice(inputToken).catch(() => {});
        }
        if (!outputPrice && outputToken) {
          console.log(`[SwapScreen] Fetching missing output token price for ${outputToken.symbol}`);
          getTokenPrice(outputToken).catch(() => {});
        }
      }, 100);
    }

    // Final fallback: show loading state
    return `1 ${inputToken.symbol} = ... ${outputToken.symbol}`;
  }, [inputToken, outputToken, inputValue, estimatedOutputAmount, currentPriceRef, getTokenPrice]);

  // State to trigger conversion rate updates when prices change
  const [conversionRateVersion, setConversionRateVersion] = useState(0);

  // Force conversion rate update when token prices are fetched
  const triggerConversionRateUpdate = useCallback(() => {
    setConversionRateVersion(prev => prev + 1);
  }, []);

  // Memoize the conversion rate to prevent unnecessary calculations
  const conversionRate = useMemo(() => getConversionRate(), [getConversionRate, conversionRateVersion]);

  // Update conversion rate when token prices change
  useEffect(() => {
    const checkPrices = () => {
      if (inputToken && outputToken) {
        const inputPrice = swapDataCache.getTokenPrice(inputToken.address) || currentPriceRef.current;
        const outputPrice = swapDataCache.getTokenPrice(outputToken.address);
        
        if (inputPrice && outputPrice) {
          triggerConversionRateUpdate();
        }
      }
    };

    // Check immediately
    checkPrices();
    
    // Set up an interval to check for price updates
    const interval = setInterval(checkPrices, 1000);
    
    return () => clearInterval(interval);
  }, [inputToken, outputToken, triggerConversionRateUpdate]);

  // ✅ Simple swap button validation - no arbitrary limits, just basic checks
  const isSwapButtonEnabled = useCallback(() => {
    // Basic wallet and loading checks
    if (!connected || loading) return false;
    
    // Check if tokens are available
    if (!inputToken || !outputToken) return false;
    
    // Check if input amount is valid
    const inputAmount = parseFloat(inputValue);
    if (isNaN(inputAmount) || inputAmount <= 0) return false;
    
    // Only check balance if we have confirmed balance data
    if (currentBalance !== null && currentBalance > 0 && inputAmount > currentBalance) {
      return false; // Only block if we have confirmed balance and it's insufficient
    }
    
    return true;
  }, [connected, loading, inputToken, outputToken, inputValue, currentBalance]);

  // Function to handle percentage calculations
  const handlePercentagePress = useCallback((percentage: number) => {
    if (!connected || !userPublicKey || currentBalance === null || currentBalance <= 0) {
      console.log('[SwapScreen] Cannot calculate percentage: no balance available');
      return;
    }

    const percentageAmount = (currentBalance * percentage) / 100;
    const formattedAmount = formatDisplayNumber(percentageAmount);
    
    // Track percentage button press
    analytics?.trackAmountEntered(
      formattedAmount,
      inputToken?.symbol || 'Unknown',
      'percentage',
      userPublicKey?.toBase58()
    );
    
    setInputValue(formattedAmount);
  }, [connected, userPublicKey, currentBalance, analytics, inputToken]);

  // Function to clear input
  const handleClearPress = useCallback(() => {
    setInputValue('0');
  }, []);

  // Enhanced insufficient balance checking with visual feedback
  useEffect(() => {
    const inputAmount = parseFloat(inputValue);
    
    // Only check if we have a valid input amount and balance
    if (inputAmount > 0 && currentBalance !== null && inputToken) {
      if (inputAmount > currentBalance) {
        const shortfall = inputAmount - currentBalance;
        const insufficientMessage = `Insufficient balance. You need ${formatDisplayNumber(shortfall)} more ${inputToken.symbol}.`;
        setErrorMsg(insufficientMessage);
        setHasInsufficientBalance(true);
        
        // Track insufficient balance event
        analytics?.trackInsufficientBalance({
          input_token_symbol: inputToken.symbol,
          input_token_address: inputToken.address,
          input_amount: inputValue,
          error_message: `Insufficient balance. Need ${formatDisplayNumber(shortfall)} more ${inputToken.symbol}`,
        });
      } else {
        // Clear error if amount is now sufficient
        setErrorMsg('');
        setHasInsufficientBalance(false);
      }
    } else if (inputAmount === 0 || isNaN(inputAmount)) {
      // Clear error for zero or invalid amounts
      setErrorMsg('');
      setHasInsufficientBalance(false);
    }
  }, [inputValue, currentBalance, inputToken, analytics]);

  // Function to handle keypad input
  const handleKeyPress = (key: string) => {
    // No need to manually clear error here since useEffect handles it

    if (key === 'delete') {
      setInputValue(prev => prev.slice(0, -1) || '0');
      return;
    }

    if (key === 'clear') {
      handleClearPress();
      return;
    }

    if (key === 'max') {
      handleMaxButtonClick();
      return;
    }

    if (key === '75%') {
      handlePercentagePress(75);
      return;
    }

    if (key === '50%') {
      handlePercentagePress(50);
      return;
    }

    if (key === '.') {
      if (inputValue.includes('.')) return;
    }

    let newValue: string;
    if (inputValue === '0' && key !== '.') {
      newValue = key;
    } else {
      newValue = inputValue + key;
    }
    
    setInputValue(newValue);
    
    // Track amount entry via keypad (debounced to avoid too many events)
    if (parseFloat(newValue) > 0) {
      analytics?.trackAmountEntered(
        newValue,
        inputToken?.symbol || 'Unknown',
        'keypad',
        userPublicKey?.toBase58()
      );
    }
  };

  // Execute swap
  const handleSwap = useCallback(async () => {
    console.log('[SwapScreen] ⚠️⚠️⚠️ SWAP BUTTON CLICKED ⚠️⚠️⚠️');
    console.log(`[SwapScreen] Provider: Jupiter, Amount: ${inputValue} ${inputToken?.symbol || 'token'}`);

    const swapStartTime = Date.now();

    // Track swap execution started
    analytics?.trackSwapStarted({
      input_token_symbol: inputToken?.symbol,
      input_token_address: inputToken?.address,
      output_token_symbol: outputToken?.symbol,
      output_token_address: outputToken?.address,
      input_amount: inputValue,
      swap_provider: 'Jupiter',
    });

    if (!connected || !userPublicKey) {
      console.log('[SwapScreen] Error: Wallet not connected');
      analytics?.trackSwapFailure({
        error_message: 'Wallet not connected',
        input_token_symbol: inputToken?.symbol,
        output_token_symbol: outputToken?.symbol,
        input_amount: inputValue,
        swap_provider: 'Jupiter',
      });
      showToast('Wallet not connected. Please connect your wallet first.', true);
      return;
    }

    if (!inputToken || !outputToken) {
      console.log('[SwapScreen] Error: Tokens not initialized');
      analytics?.trackSwapFailure({
        error_message: 'Tokens not initialized',
        input_token_symbol: inputToken?.symbol,
        output_token_symbol: outputToken?.symbol,
        input_amount: inputValue,
        swap_provider: 'Jupiter',
      });
      showToast('Tokens not loaded. Please wait for tokens to load or select tokens first.', true);
      return;
    }

    if (isNaN(parseFloat(inputValue)) || parseFloat(inputValue) <= 0) {
      console.log('[SwapScreen] Error: Invalid amount input:', inputValue);
      analytics?.trackSwapFailure({
        error_message: 'Invalid amount input',
        input_token_symbol: inputToken.symbol,
        output_token_symbol: outputToken.symbol,
        input_amount: inputValue,
        swap_provider: 'Jupiter',
      });
      showToast('Invalid amount. Please enter a valid amount to swap.', true);
      return;
    }

    // ✅ OPTIMIZED: Fast balance check using cached portfolio data (no API calls)
    const inputAmount = parseFloat(inputValue);
    const balanceCheckStartTime = performance.now();
    let balanceCheckTime = 0; // Initialize for scope access
    
    try {
      // Quick balance verification using cached data (saves 1-3 seconds)
      const balanceCheck = swapBalanceService.hasSufficientBalance(inputToken, inputAmount);
      balanceCheckTime = performance.now() - balanceCheckStartTime;
      
      console.log(`[SwapScreen] ⚡ FAST: Balance check completed in ${balanceCheckTime.toFixed(2)}ms`, {
        confidence: balanceCheck.confidence,
        dataSource: balanceCheck.dataSource,
        hasSufficient: balanceCheck.hasSufficient,
        currentBalance: balanceCheck.currentBalance
      });
      
      // Track balance check performance
      analytics?.trackEvent?.('swap_balance_check_performance', {
        response_time_ms: balanceCheckTime,
        confidence: balanceCheck.confidence,
        data_source: balanceCheck.dataSource,
        has_sufficient: balanceCheck.hasSufficient,
        input_token: inputToken.symbol,
        input_amount: inputAmount,
        timestamp: new Date().toISOString()
      });
      
      if (!balanceCheck.hasSufficient) {
        console.log('[SwapScreen] ⚡ FAST: Insufficient balance detected using cached data');
        const shortfall = balanceCheck.shortfall || 0;
        
        analytics?.trackSwapFailure({
          error_message: `Insufficient balance. Missing ${formatDisplayNumber(shortfall)} ${inputToken.symbol}`,
          input_token_symbol: inputToken.symbol,
          output_token_symbol: outputToken.symbol,
          input_amount: inputValue,
          swap_provider: 'Jupiter',
        });
        
        // Track additional performance metrics separately
        analytics?.trackEvent?.('swap_balance_check_failure', {
          balance_check_source: balanceCheck.dataSource,
          balance_check_confidence: balanceCheck.confidence,
          balance_check_time_ms: balanceCheckTime,
          input_token: inputToken.symbol,
          shortfall: shortfall,
          timestamp: new Date().toISOString()
        });
        
        const errorMessage = balanceCheck.confidence === 'low' 
          ? `Insufficient balance detected. Please refresh your wallet and try again.`
          : `Insufficient balance. You need ${formatDisplayNumber(shortfall)} more ${inputToken.symbol} for this swap.`;
        
        showToast(errorMessage, true);
        return;
      } else {
        console.log(`[SwapScreen] ⚡ FAST: Balance check passed using ${balanceCheck.dataSource} data with ${balanceCheck.confidence} confidence`);
        
        // Update current balance with cached value for UI consistency
        setCurrentBalance(balanceCheck.currentBalance);
        
        // Track successful balance validation
        analytics?.trackEvent?.('swap_balance_validation_success', {
          input_token: inputToken.symbol,
          balance_amount: balanceCheck.currentBalance,
          required_amount: inputAmount,
          confidence: balanceCheck.confidence,
          data_source: balanceCheck.dataSource,
          validation_time_ms: balanceCheckTime,
          timestamp: new Date().toISOString()
        });
      }
    } catch (balanceServiceError) {
      balanceCheckTime = performance.now() - balanceCheckStartTime;
      console.error('[SwapScreen] ❌ Error in optimized balance check, falling back to original validation:', balanceServiceError);
      
      // Track balance service errors
      analytics?.trackEvent?.('swap_balance_service_error', {
        error_message: balanceServiceError instanceof Error ? balanceServiceError.message : String(balanceServiceError),
        input_token: inputToken.symbol,
        fallback_time_ms: balanceCheckTime,
        timestamp: new Date().toISOString()
      });
      
      // Fallback to original balance check logic
      if (currentBalance !== null && inputAmount > currentBalance) {
        console.log('[SwapScreen] FALLBACK: Using existing currentBalance for validation');
        
        analytics?.trackSwapFailure({
          error_message: `Insufficient balance (fallback validation). Missing ${formatDisplayNumber(inputAmount - currentBalance)} ${inputToken.symbol}`,
          input_token_symbol: inputToken.symbol,
          output_token_symbol: outputToken.symbol,
          input_amount: inputValue,
          swap_provider: 'Jupiter',
        });
        
        // Track fallback usage separately
        analytics?.trackEvent?.('swap_balance_fallback_used', {
          balance_check_source: 'fallback_current_balance',
          input_token: inputToken.symbol,
          current_balance: currentBalance,
          required_amount: inputAmount,
          timestamp: new Date().toISOString()
        });
        
        showToast(`Insufficient balance. You need ${formatDisplayNumber(inputAmount - currentBalance)} more ${inputToken.symbol} for this swap.`, true);
        return;
      }
    }

    console.log('[SwapScreen] Starting swap with:', {
      provider: 'Jupiter',
      inputToken: inputToken.symbol,
      outputToken: outputToken.symbol,
      amount: inputValue
    });

    setLoading(true);
    setResultMsg('');
    setErrorMsg('');

    try {
      // ✅ PERFORMANCE: Track complete swap execution time
      const swapExecutionStartTime = performance.now();
      
      // Execute the swap using the trade service with the selected provider
      console.log('[SwapScreen] 🚀 Calling TradeService.executeSwap with optimizations enabled');
      
      // Parse USD value from outputTokenUsdValue (remove $ and convert to number)
      const usdValue = parseFloat(outputTokenUsdValue.replace('$', '').replace(',', '')) || 0;
      console.log('[SwapScreen] Passing USD value to trade service:', usdValue);
      
      // Track swap initiation
      analytics?.trackEvent?.('swap_execution_initiated', {
        input_token: inputToken.symbol,
        output_token: outputToken.symbol,
        input_amount: inputValue,
        usd_value: usdValue,
        swap_provider: 'Jupiter',
        optimizations_enabled: true,
        timestamp: new Date().toISOString()
      });
      
      const response = await TradeService.executeSwap(
        inputToken,
        outputToken,
        inputValue,
        userPublicKey,
        signTransaction,
        {
          statusCallback: (status) => {
            console.log('[SwapScreen] Status update:', status);
            if (isMounted.current) {
              setResultMsg(status);

              // Check if the status message indicates completion
              if (status.toLowerCase().includes('complete') ||
                status.toLowerCase().includes('successful') ||
                status === 'Transaction complete! ✓') {
                console.log('[SwapScreen] Completion status received, resetting loading state');
                setLoading(false);
              }
            }
          },
          isComponentMounted: () => isMounted.current
        },
        'Jupiter',
        {
          outputUsdValue: usdValue // Pass the USD value from swap screen
        },
        analytics
      );

      const swapExecutionTime = performance.now() - swapExecutionStartTime;
      console.log(`[SwapScreen] 🎯 TradeService.executeSwap completed in ${swapExecutionTime.toFixed(2)}ms`);
      console.log('[SwapScreen] TradeService.executeSwap response:', JSON.stringify(response));
      console.log('[SwapScreen] Output amount for fee calculation:', response.outputAmount);

      if (response.success && response.signature) {
        if (isMounted.current) {
          const totalSwapTime = Date.now() - swapStartTime;
          console.log(`[SwapScreen] ✅ Swap successful in ${totalSwapTime}ms! Signature:`, response.signature);
          
          // Track successful swap
          analytics?.trackSwapSuccess({
            input_token_symbol: inputToken.symbol,
            input_token_address: inputToken.address,
            output_token_symbol: outputToken.symbol,
            output_token_address: outputToken.address,
            input_amount: inputValue,
            output_amount: String(response.outputAmount || 0),
            swap_provider: 'Jupiter',
            transaction_signature: response.signature,
            swap_duration_ms: totalSwapTime,
          });
          
          // Track performance metrics separately
          analytics?.trackEvent?.('swap_performance_metrics', {
            swap_execution_time_ms: swapExecutionTime,
            balance_check_time_ms: balanceCheckTime,
            total_swap_time_ms: totalSwapTime,
            optimizations_enabled: true,
            performance_category: totalSwapTime < 2000 ? 'fast' : totalSwapTime < 5000 ? 'normal' : 'slow',
            input_token: inputToken.symbol,
            output_token: outputToken.symbol,
            success: true,
            timestamp: new Date().toISOString()
          });
          
          setResultMsg(`Swap successful!`);
          setSolscanTxSig(response.signature);
          
          // Show success toast notification - use estimatedOutputAmount which is already properly formatted
          const actualOutputAmount = response.outputAmount 
            ? (response.outputAmount / Math.pow(10, outputToken.decimals)).toFixed(outputToken.decimals <= 6 ? outputToken.decimals : 6)
            : estimatedOutputAmount;
          
          showToast(
            `Successfully swapped ${inputValue} ${inputToken.symbol} for ${formatDisplayNumber(actualOutputAmount)} ${outputToken.symbol}`,
            false, // isError
            true   // isSuccess
          );

          // Wait a moment for the fee collection alert to show
          setTimeout(() => {
            console.log('[SwapScreen] Checking if fee alert is visible...');
          }, 500);

          // Reset input value immediately after successful swap
          console.log('[SwapLogic] Resetting input value to 0 after successful swap');
          setInputValue('0');

          onSwapSuccess?.(response.signature, inputToken, outputToken, inputValue, String(response.outputAmount || 0));
          
        }
      } else {
        const totalSwapTime = Date.now() - swapStartTime;
        const swapExecutionTime = performance.now() - swapExecutionStartTime;
        
        console.log(`[SwapScreen] ❌ Swap response not successful after ${totalSwapTime}ms:`, response);
        
        // Track swap failure
        analytics?.trackSwapFailure({
          input_token_symbol: inputToken.symbol,
          input_token_address: inputToken.address,
          output_token_symbol: outputToken.symbol,
          output_token_address: outputToken.address,
          input_amount: inputValue,
          swap_provider: 'Jupiter',
          error_message: response.error?.toString() || 'Transaction failed',
          swap_duration_ms: totalSwapTime,
        });
        
        // Track performance metrics for failures separately
        analytics?.trackEvent?.('swap_performance_metrics', {
          swap_execution_time_ms: swapExecutionTime,
          balance_check_time_ms: balanceCheckTime,
          total_swap_time_ms: totalSwapTime,
          optimizations_enabled: true,
          failure_stage: 'swap_execution',
          input_token: inputToken.symbol,
          output_token: outputToken.symbol,
          success: false,
          error_message: response.error?.toString() || 'Transaction failed',
          timestamp: new Date().toISOString()
        });
        
        throw new Error(response.error?.toString() || 'Transaction failed');
      }
    } catch (err: any) {
      console.error('[SwapScreen] Swap error caught:', err);
      console.error('[SwapScreen] Error details:', JSON.stringify(err, null, 2));

      if (isMounted.current) {
        let mayHaveSucceeded = false;
        let errorMessage = err.message || 'Swap failed';

        // Handle special case where transaction might have succeeded
        if (err.message && (err.message.includes('confirmation failed') || err.message.includes('may have succeeded'))) {
          mayHaveSucceeded = true;

          // Extract signature if available
          const signatureMatch = err.message.match(/Signature: ([a-zA-Z0-9]+)/);
          const signature = signatureMatch ? signatureMatch[1] : null;

          if (signature && signature !== 'Unknown') {
            errorMessage = 'Transaction sent but confirmation timed out.';
            setSolscanTxSig(signature);

            // Reset input value for timeout cases where transaction likely succeeded
            console.log('[SwapLogic] Resetting input value to 0 after likely successful swap (timeout case)');
            setInputValue('0');

            // Call onSwapSuccess callback for timeout cases where transaction likely succeeded
            onSwapSuccess?.(signature, inputToken, outputToken, inputValue, estimatedOutputAmount);

            // Show an alert for timeout cases (this needs interactive buttons)
            Alert.alert(
              'Transaction Status Uncertain',
              'Your transaction was sent but confirmation timed out. It may have succeeded. You can check the status on Solscan.',
              [
                {
                  text: 'View on Solscan',
                  onPress: () => {
                    // Open transaction on Solscan
                    const url = `https://solscan.io/tx/${signature}`;
                    Linking.openURL(url).catch(err => {
                      console.error('[SwapScreen] Error opening Solscan URL:', err);
                    });
                  }
                },
                {
                  text: 'OK',
                  onPress: () => {
                    setInputValue('0');
                    fetchBalance();
                  }
                }
              ]
            );

            // Return early so we don't show the standard error notification
            return;
          } else {
            errorMessage = 'Your transaction may have succeeded but confirmation timed out. Check your wallet for changes.';
          }
        }

        console.log('[SwapScreen] Setting error message:', errorMessage);
        setErrorMsg(errorMessage);
        
        // Show error toast notification
        showToast(errorMessage, true, false);

        // Track swap failure
        analytics?.trackSwapFailure({
          input_token_symbol: inputToken?.symbol,
          input_token_address: inputToken?.address,
          output_token_symbol: outputToken?.symbol,
          output_token_address: outputToken?.address,
          input_amount: inputValue,
          swap_provider: 'Jupiter',
          error_message: errorMessage,
          swap_duration_ms: Date.now() - swapStartTime,
        });

        // Show the error via TransactionNotification (JupiterService already provides user-friendly messages)
        if (!mayHaveSucceeded) {
          showToast(errorMessage, true);
        }
      }
    } finally {
      if (isMounted.current) {
        console.log('[SwapScreen] Swap process completed, resetting loading state');
        setLoading(false);
      }
    }
  }, [
    connected,
    userPublicKey,
    inputValue,
    inputToken,
    outputToken,
    signTransaction,
    fetchBalance,
    estimatedOutputAmount,
    loading,
    analytics,
    onSwapSuccess
  ]);

  // View transaction on Solscan
  const viewTransaction = useCallback(() => {
    if (solscanTxSig) {
      const url = `https://solscan.io/tx/${solscanTxSig}`;
      Linking.openURL(url).catch(err => {
        console.error('[SwapScreen] Error opening Solscan URL:', err);
      });
    }
  }, [solscanTxSig]);

  // Function to swap input and output tokens
  const handleSwapTokens = useCallback(async () => {
    if (!isMounted.current || pendingTokenOps.input || pendingTokenOps.output) {
      console.log('[SwapScreen] Token operations pending, cannot swap tokens now.');
      return;
    }

    console.log('[SwapScreen] Swapping input and output tokens.');

    // Track swap tokens flipped
    analytics?.trackSwapTokensFlipped({
      input_token_symbol: inputToken?.symbol,
      input_token_address: inputToken?.address,
      output_token_symbol: outputToken?.symbol,
      output_token_address: outputToken?.address,
      input_amount: inputValue,
      output_amount: estimatedOutputAmount,
    });

    // Store current values temporarily
    const tempInputToken = inputToken;
    const tempOutputToken = outputToken;
    const tempInputValue = inputValue;
    const tempEstimatedOutputAmount = estimatedOutputAmount;

    // Set operations as pending
    setPendingTokenOps({ input: true, output: true });

    // Swap tokens
    setInputToken(tempOutputToken);
    setOutputToken(tempInputToken);

    // Swap amounts (new input amount becomes the previous output amount)
    // Reset output amount as it will be recalculated
    setInputValue(tempEstimatedOutputAmount || '0'); // Use '0' if undefined
    setEstimatedOutputAmount(tempInputValue); // Old input becomes new 'estimated' output temporarily, will be overwritten

    // Reset and fetch new data for the new input token
    setCurrentBalance(null);
    setCurrentTokenPrice(null);
    currentPriceRef.current = null;

    if (tempOutputToken && connected && userPublicKey) {
      try {
        const balance = await fetchBalance(tempOutputToken, false); // Use our new function with portfolio lookup
        // Don't need to set currentBalance here as fetchBalance already does it
        const price = await fetchTokenPrice(tempOutputToken);
        if (isMounted.current && price !== null) {
          setCurrentTokenPrice(price);
          currentPriceRef.current = price;
        }
      } catch (error) {
        console.error('[SwapScreen] Error fetching data for new input token after swap:', error);
        if (isMounted.current) {
          setErrorMsg('Error updating token data after swap.');
          setTimeout(() => setErrorMsg(''), 3000);
        }
      }
    }
    
    // Mark operations as complete
    setPendingTokenOps({ input: false, output: false });

    // Trigger a re-estimation of the swap if the new input value is greater than 0
    if (parseFloat(tempEstimatedOutputAmount || '0') > 0) {
      // We need to call estimateSwap or a similar function here
      // For now, this will be handled by the useEffect that depends on inputValue or inputToken
      console.log('[SwapScreen] Triggering swap estimation after token swap.');
    }
  }, [
    inputToken, 
    outputToken, 
    inputValue, 
    estimatedOutputAmount, 
    connected, 
    userPublicKey,
    fetchTokenBalance, 
    fetchTokenPrice,
    setPendingTokenOps,
    analytics
  ]);

  // Update effects
  useEffect(() => {
    if (!tokensInitialized) {
      initializeTokens();
    } else if (routeParams.shouldInitialize) {
      // If the component needs to re-initialize with new route params
      console.log('[SwapScreen] Re-initializing from route params', routeParams);
      setTokensInitialized(false); // This will trigger initializeTokens() in the next effect

      // Clear the shouldInitialize flag to prevent re-initialization loops
      if (navigation?.setParams) {
        // Update the route params to remove shouldInitialize
        navigation.setParams({ ...routeParams, shouldInitialize: false });
      }
    }
  }, [tokensInitialized, initializeTokens, routeParams, navigation]);

  // Initialize tokens and handle initial data fetching - run only when essential dependencies change
  useEffect(() => {
    // Reset states only on initial mount or token changes
    setResultMsg('');
    setErrorMsg('');
    setSolscanTxSig('');

    // Initialize tokens if not already initialized
    if (!tokensInitialized) {
      initializeTokens();
      return;
    }

    // Skip if we've already done initial fetch for current token combination
    const tokenKey = `${inputToken?.address || 'none'}-${userPublicKey?.toString() || 'none'}`;
    
    if (currentTokenKey.current === tokenKey && hasInitialFetchRun.current) {
      return;
    }
    
    currentTokenKey.current = tokenKey;
    hasInitialFetchRun.current = true;

    if (connected && userPublicKey && inputToken) {
      console.log('[SwapScreen] Initialized tokens already exist, scheduling updates...');

      // Clear any pending timers to avoid conflicts
      if (priceUpdateTimer.current) {
        clearTimeout(priceUpdateTimer.current);
      }
      
      if (estimateSwapTimer.current) {
        clearTimeout(estimateSwapTimer.current);
      }

      // Use a sequence of operations with proper timing gaps
      const fetchSequence = async () => {
        if (!isMounted.current) return;
        
        try {
          // 1. First fetch balance using our new portfolio-aware function
          const balance = await fetchBalance(inputToken, false); // Use portfolio lookup first
          if (!isMounted.current) return;
          
          // Don't need to set currentBalance here as fetchBalance already does it
          
          // 2. Next fetch input token price (with small delay)
          setTimeout(async () => {
            if (!isMounted.current) return;
            
            const price = await fetchTokenPrice(inputToken);
            if (!isMounted.current) return;
            
            if (price !== null) {
              currentPriceRef.current = price;
              
              // Debounce the actual state update
              priceUpdateTimer.current = setTimeout(() => {
                if (isMounted.current) {
                  setCurrentTokenPrice(price);
                }
              }, PRICE_UPDATE_DEBOUNCE / 2);
            }
          }, 100);
        } catch (error) {
          console.error('[SwapScreen] Error updating token data:', error);
        }
      };
      
      // Start the sequence with a small delay
      const timer = setTimeout(fetchSequence, 200);

      return () => {
        clearTimeout(timer);
        if (priceUpdateTimer.current) {
          clearTimeout(priceUpdateTimer.current);
        }
        if (estimateSwapTimer.current) {
          clearTimeout(estimateSwapTimer.current);
        }
      };
    }
  }, [tokensInitialized, initializeTokens, connected, userPublicKey, inputToken]);
  
  // Update output estimate when input changes - immediate for cached prices
  useEffect(() => {
    // For immediate response, call estimateSwap directly if we have cached input price
    if (parseFloat(inputValue) > 0) {
      // Call immediately - the function itself will handle debouncing for API calls
      estimateSwap();
    } else if (estimatedOutputAmount !== '0') {
      setEstimatedOutputAmount('0');
      setOutputTokenUsdValue('$0.00');
    }
  }, [inputValue, estimateSwap, estimatedOutputAmount]);

  return {
    // Token data
    inputToken,
    outputToken,
    currentBalance,
    currentTokenPrice,
    
    // UI state
    inputValue,
    estimatedOutputAmount,
    outputTokenUsdValue,
    showSelectTokenModal,
    selectingWhichSide,
    loading,
    resultMsg,
    errorMsg,
    solscanTxSig,
    pendingTokenOps,
    isCalculatingOutput,
    isInCooldown,
    hasInsufficientBalance,
    
    // Computed values
    conversionRate,
    
    // State updaters
    setInputValue,
    setShowSelectTokenModal,
    setSelectingWhichSide,
    
    // Action handlers
    handleTokenSelected,
    handleMaxButtonClick,
    handleKeyPress,
    handleSwap,
    viewTransaction,
    calculateUsdValue,
    isSwapButtonEnabled,
    handleSwapTokens,
    handlePercentagePress,
    handleClearPress,
    handleCooldownComplete,
    
    // Token operations
    fetchBalance,
    getTokenPrice
  };
} 