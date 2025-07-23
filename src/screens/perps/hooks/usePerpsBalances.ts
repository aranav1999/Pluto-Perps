import { useState, useEffect, useRef, useCallback } from 'react';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { 
  selectIsDriftServiceReady,
  selectHasDriftUserAccount
} from '@/shared/state/driftService';
import { 
  selectHasUserAccountByWallet
} from '@/shared/state/perpsPositions';
import { setPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { store } from '@/shared/state/store';
import { JupiterService } from '@/modules/swap/services/jupiterService';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { PublicKey } from '@solana/web3.js';

const checkCanCreateDriftUserAccount = (driftService: any): boolean => {
  if (!driftService) {
    console.warn('No drift service available');
    return false;
  }
  return true;
};

export const usePerpsBalances = () => {
  const dispatch = useAppDispatch();
  const { driftService, isInitializing } = useDrift();
  const { refreshAfterPerpOperation } = useBalanceRefresh();
  const { signTransaction } = useWallet();
  const walletAddress = useAppSelector((state) => state.auth.address);
  
  // Get state from Redux
  const perpBalance = useAppSelector((state) => state.portfolio.perpBalance) || 0;
  const perpBalanceLoading = useAppSelector((state) => state.portfolio.perpBalanceLoading ?? true);
  const hasPerpUserAccount = useAppSelector((state) => state.portfolio.hasPerpUserAccount ?? false);
  const freeCollateral = useAppSelector((state) => state.portfolio.freeCollateral) || 0;
  const portfolioState = useAppSelector((state) => state.portfolio);
  
  // Get drift service state from Redux using perpsPositions selectors
  const isDriftServiceReadyRedux = useAppSelector(selectIsDriftServiceReady);
  const hasDriftUserAccountRedux = useAppSelector((state) => 
    walletAddress ? selectHasUserAccountByWallet(state, walletAddress) : false
  );
  
  // Check drift service readiness directly from UnifiedDriftManager as fallback
  const isDriftServiceReadyDirect = unifiedDriftManager.isReady();
  
  // Use the more permissive check - either Redux or direct check
  const isDriftServiceReady = isDriftServiceReadyRedux || isDriftServiceReadyDirect;
  // ✅ FIXED: Only use Redux state for account status - drift service existence doesn't mean user has account
  const hasDriftUserAccount = hasDriftUserAccountRedux;

  // Get drift service with robust fallback - this is the key fix
  const getActiveDriftService = useCallback(() => {
    // Always use unifiedDriftManager as the single source of truth
    const managerService = unifiedDriftManager.getDriftService();
    if (managerService) {
      return managerService;
    }
    
    // If manager doesn't have service, it means drift is not initialized
    console.warn('Drift service not available from unifiedDriftManager');
    return null;
  }, []);
  
  // Get actual wallet balances from portfolio Redux state
  const actualSolBalance = useAppSelector((state) => state.portfolio.solBalance) || 0;
  const birdeyeTokens = useAppSelector((state) => state.portfolio.birdeyeData.tokens) || [];
  const solPrice = useAppSelector((state) => state.portfolio.solPrice) || 0;
  
  // Calculate actual token balances and prices
  const usdcToken = birdeyeTokens.find(token => 
    token.symbol === 'USDC' || token.address === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  );
  const actualUsdcBalance = usdcToken?.balance || '0';
  const usdcPrice = usdcToken?.priceInUSD || 1; // USDC should be ~$1
  
  const sendToken = birdeyeTokens.find(token => 
    token.symbol === 'SEND' || token.address === 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa'
  );
  const actualSendBalance = sendToken?.balance || '0';
  const sendPrice = sendToken?.priceInUSD || 0;
  
  // State for wallet balances - using actual data
  const [walletBalances, setWalletBalances] = useState<{ sol: number; usdc: number }>({ sol: 0, usdc: 0 });
  
  // State for processing
  const [isProcessingDeposit, setIsProcessingDeposit] = useState(false);
  const [isProcessingWithdraw, setIsProcessingWithdraw] = useState(false);
  
  // Track if we've fetched initial balance
  const hasInitialFetch = useRef(false);
  
  // ✅ PERFORMANCE: Add debouncing to prevent excessive refresh calls
  const refreshDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const lastRefreshTimeRef = useRef<number>(0);
  const REFRESH_DEBOUNCE_MS = 2000; // Wait 2 seconds between refreshes
  
  // Refresh balance function
  const refreshBalance = useCallback(async () => {
    const activeDriftService = getActiveDriftService();
    if (!activeDriftService || !isDriftServiceReady) {
      console.log('⏭️ Skipping balance refresh - service not ready');
      return;
    }

    // ✅ PERFORMANCE: Debounce rapid successive calls
    const now = Date.now();
    if (now - lastRefreshTimeRef.current < REFRESH_DEBOUNCE_MS) {
      console.log('⏳ Balance refresh debounced - too soon after last refresh');
      return;
    }
    
    // Clear any pending debounced calls
    if (refreshDebounceRef.current) {
      clearTimeout(refreshDebounceRef.current);
      refreshDebounceRef.current = null;
    }
    
    lastRefreshTimeRef.current = now;

    try {
      dispatch(setPerpBalanceLoading(true));

      // ✅ NEW: Quick validation to prevent fetching from invalid subaccounts
      try {
        const hasValidAccount = await activeDriftService.hasValidActiveUserAccount();
        if (!hasValidAccount) {
          console.log('⏭️ Skipping balance refresh - no valid active subaccount');
          dispatch(setPerpBalance({ 
            balance: 0, 
            hasUserAccount: false,
            freeCollateral: 0 
          }));
          return;
        }
      } catch (validationError) {
        console.warn('⚠️ Balance validation failed, proceeding with fallback checks:', validationError);
      }

      // Check if user account exists with retry logic for network failures
      let userExists = false;
      try {
        userExists = await activeDriftService.hasUserAccountWithRetry();
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        if (errorMessage.includes('Network error')) {
          console.warn('⚠️ Network error during balance refresh, will retry later:', error);
          // Don't update state on network errors, keep existing state
          return;
        }
        // For non-network errors, treat as account doesn't exist
        console.warn('❌ Error checking user account:', error);
        userExists = false;
      }

      if (userExists) {
        const totalCollateralBN = await activeDriftService.getTotalCollateral();
        const freeCollateralBN = await activeDriftService.getFreeCollateral();
        
        const totalCollateralUsd = totalCollateralBN.toNumber() / 1e6;
        const freeCollateralUsd = freeCollateralBN.toNumber() / 1e6;

        // Update Redux state with both balance and freeCollateral
        dispatch(setPerpBalance({ 
          balance: totalCollateralUsd, 
          hasUserAccount: true,
          freeCollateral: freeCollateralUsd 
        }));
        
        console.log('✅ Balance refreshed:', { totalCollateralUsd, freeCollateralUsd });
      } else {
        // ✅ CONSERVATIVE: Update Redux state for no account ONLY if we're certain
        console.log('⚠️ No user account found - setting account status to false');
        dispatch(setPerpBalance({ 
          balance: 0, 
          hasUserAccount: false,
          freeCollateral: 0 
        }));
        console.log('⚠️ No user account found');
      }
    } catch (error) {
      console.error('❌ Error refreshing drift balance:', error);
      // ✅ CONSERVATIVE: On error, don't change account status - preserve existing state
      const currentState = store.getState()?.portfolio;
      if (currentState) {
        console.log('⚠️ Error occurred, preserving existing account status:', currentState.hasPerpUserAccount);
        dispatch(setPerpBalance({ 
          balance: currentState.perpBalance || 0, 
          hasUserAccount: currentState.hasPerpUserAccount || false,
          freeCollateral: currentState.freeCollateral || 0
        }));
      } else {
        // Fallback if can't get current state
        dispatch(setPerpBalance({ 
          balance: 0, 
          hasUserAccount: false,
          freeCollateral: 0 
        }));
      }
    } finally {
      dispatch(setPerpBalanceLoading(false));
    }
  }, [getActiveDriftService, isDriftServiceReady, dispatch]);
  
  // Initial fetch when drift service becomes ready
  useEffect(() => {
    if (!isDriftServiceReady || !walletAddress) {
      hasInitialFetch.current = false;
      return;
    }
    
    if (!hasInitialFetch.current) {
      console.log('🚀 Initial perp balance fetch');
      hasInitialFetch.current = true;
      refreshBalance();
    }
  }, [isDriftServiceReady, walletAddress, refreshBalance]);
  
  // Reset when wallet changes
  useEffect(() => {
    hasInitialFetch.current = false;
  }, [walletAddress]);
  
  // Update wallet balances with actual portfolio data
  useEffect(() => {
    setWalletBalances({ 
      sol: actualSolBalance, 
      usdc: parseFloat(actualUsdcBalance) || 0 
    });
  }, [actualSolBalance, actualUsdcBalance]);
  
  // Handle deposit with token support
  const handleDeposit = useCallback(async (amount: number, token?: TokenInfo): Promise<boolean> => {
    console.log('🚀 handleDeposit called with amount:', amount, 'token:', token?.symbol);
    
    // Get the single drift service instance
    const effectiveDriftService = getActiveDriftService();
    
    if (!effectiveDriftService || amount <= 0) {
      console.error('❌ No drift service available or invalid amount');
      throw new Error('Trading service not available. Please try again.');
    }

    // Final readiness validation using unifiedDriftManager
    const managerStatus = unifiedDriftManager.getStatus();
    if (!managerStatus.isReady) {
      console.error('❌ UnifiedDriftManager not ready:', managerStatus);
      throw new Error('Trading service initializing. Please wait.');
    }

    console.log('🔄 Setting isProcessingDeposit to true');
    setIsProcessingDeposit(true);
    
    // Track if we created an account in this session to avoid double init
    let accountCreatedInThisSession = false;
    
    try {
      if (!checkCanCreateDriftUserAccount(effectiveDriftService)) {
        throw new Error('Drift service not available');
      }

      // ✅ ENHANCED: More robust account status checking
      let userHasAccount = hasPerpUserAccount;
      
      if (!userHasAccount) {
        try {
          // ✅ STRATEGY 1: Try to get balance first (most reliable)
          console.log('💰 Checking account via balance fetch...');
          try {
            const totalCollateral = await effectiveDriftService.getTotalCollateral();
            // ✅ CONSERVATIVE: Only set account to true if balance is meaningful AND > 0
            if (totalCollateral !== null && totalCollateral !== undefined && !totalCollateral.isZero()) {
              console.log('✅ Account verified via balance fetch - user has account with meaningful balance');
              userHasAccount = true;
              dispatch(setPerpBalance({ 
                balance: totalCollateral.toNumber() / 1e6, 
                hasUserAccount: true,
                freeCollateral: freeCollateral 
              }));
            } else {
              console.log('⚠️ Balance fetch returned zero or null - account verification uncertain');
            }
          } catch (balanceError) {
            console.log('💰 Balance fetch failed, trying account existence check...');
            
            // ✅ STRATEGY 2: Fallback to hasUserAccount check - but be more careful
            try {
              const accountExists = await effectiveDriftService.hasUserAccount();
              if (accountExists) {
                // ✅ CONSERVATIVE: Double-check with user.exists() before setting to true
                const userExistsCheck = await effectiveDriftService.getUser().exists();
                if (userExistsCheck) {
                  console.log('✅ Account verified via existence check with double verification');
                  userHasAccount = true;
                  dispatch(setPerpBalance({ 
                    balance: perpBalance, 
                    hasUserAccount: true,
                    freeCollateral: freeCollateral 
                  }));
                } else {
                  console.log('⚠️ Account existence check passed but user.exists() failed - staying conservative');
                }
              } else {
                console.log('⚠️ Account existence check failed');
              }
            } catch (existsError) {
              console.log('⚠️ Account existence check threw error:', existsError);
            }
          }
        } catch (checkError) {
          console.warn('⚠️ Account verification uncertain, proceeding with creation...', checkError);
          // Continue with account creation if verification is uncertain
        }
      }

      if (!userHasAccount) {
        console.log('🔧 No drift user account found, creating one with optimistic flow...');
        try {
          // ✅ ROBUST: Add timeout wrapper for account creation to prevent hanging
          console.log('🚀 Starting account creation with timeout protection...');
          
          const accountCreationPromise = effectiveDriftService.initializeUserAccount();
          const timeoutPromise = new Promise<never>((_, reject) => {
            setTimeout(() => {
              reject(new Error('Account creation timeout after 15 seconds'));
            }, 15000); // 15 second timeout for full account creation
          });
          
          const initResult = await Promise.race([accountCreationPromise, timeoutPromise]);
          
          if (initResult?.userAccountTxSig) {
            console.log('✅ User account created successfully with optimistic approach:', initResult.userAccountTxSig);
            accountCreatedInThisSession = true;
            
            // ✅ OPTIMISTIC: Update Redux state immediately after account creation
            dispatch(setPerpBalance({ 
              balance: 0, // Will be updated after deposit
              hasUserAccount: true,
              freeCollateral: 0 
            }));
            
            console.log('✅ Account creation completed with optimistic state update');
          }
          if (initResult?.swiftAccountPublicKey) {
            console.log('📝 Swift account public key:', initResult.swiftAccountPublicKey?.toBase58());
          }
        } catch (initError) {
          // ✅ ENHANCED: Better error handling for various scenarios including timeouts
          const errorMessage = initError instanceof Error ? initError.message : String(initError);
          
          if (errorMessage.includes('already in use') || 
              errorMessage.includes('already exists') ||
              errorMessage.includes('account was created but could not be verified')) {
            console.log('✅ Account already exists (detected during creation), updating state and continuing...');
            dispatch(setPerpBalance({ 
              balance: perpBalance, 
              hasUserAccount: true,
              freeCollateral: freeCollateral 
            }));
          } else if (errorMessage.includes('timeout')) {
            // ✅ ROBUST: Handle timeout errors gracefully
            console.warn('⚠️ Account creation timed out, but may have succeeded. Attempting to continue...');
            
            // Try to verify if account was actually created despite timeout
            try {
              const accountExists = await effectiveDriftService.hasUserAccount();
              if (accountExists) {
                console.log('✅ Account creation succeeded despite timeout - continuing with deposit');
                dispatch(setPerpBalance({ 
                  balance: perpBalance, 
                  hasUserAccount: true,
                  freeCollateral: freeCollateral 
                }));
                accountCreatedInThisSession = true;
              } else {
                throw new Error('Account creation timed out and account does not exist. Please try again.');
              }
            } catch (verifyError) {
              throw new Error('Account creation timed out. Please try again in a moment.');
            }
          } else {
            // Re-throw other initialization errors
            throw initError;
          }
        }
      }

      console.log('💰 Proceeding with deposit transaction...');
      
      // Check if we need to swap the token to USDC first
      const USDC_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
      let finalAmount = amount;
      
      if (token && token.address !== USDC_ADDRESS) {
        console.log('🔄 Token is not USDC, need to swap first:', token.symbol);
        
        if (!signTransaction || !walletAddress) {
          throw new Error('Wallet not connected for swap operation');
        }
        
        // Define USDC token info
        const usdcToken: TokenInfo = {
          address: USDC_ADDRESS,
          symbol: 'USDC',
          name: 'USDC',
          decimals: 6,
          logoURI: ''
        };
        
        try {
          // Perform the swap using Jupiter
          console.log(`🔄 Swapping ${amount} ${token.symbol} to USDC...`);
          const swapResult = await JupiterService.executeSwap(
            token,
            usdcToken,
            amount.toString(),
            new PublicKey(walletAddress),
            signTransaction
          );
          
          console.log('🔍 Deposit swap result received:', {
            success: swapResult.success,
            signature: swapResult.signature,
            rawOutputAmount: swapResult.outputAmount,
            outputAmountType: typeof swapResult.outputAmount,
            inputAmount: amount,
            inputToken: token.symbol
          });
          
          // Check if swap was successful - Jupiter service returns { success: boolean, signature?: string }
          if (!swapResult.success || !swapResult.signature) {
            const errorMessage = swapResult.error instanceof Error ? swapResult.error.message : (swapResult.error || 'Swap failed or signature missing');
            throw new Error(errorMessage);
          }
          
          console.log('✅ Swap transaction confirmed with signature:', swapResult.signature);
          
          // ✅ CRITICAL FIX: Use the actual output amount from the swap for the deposit
          // Jupiter returns outputAmount in base units (lamports), convert to decimal
          console.log('🔍 Converting output amount:', {
            rawOutputAmount: swapResult.outputAmount,
            outputAmountType: typeof swapResult.outputAmount,
            usdcDecimals: usdcToken.decimals
          });
          
          const usdcOutputAmount = Number(swapResult.outputAmount) / Math.pow(10, usdcToken.decimals);
          
          console.log('🔍 Converted USDC amount:', {
            rawAmount: swapResult.outputAmount,
            convertedAmount: usdcOutputAmount,
            isValid: usdcOutputAmount > 0
          });

          if (usdcOutputAmount <= 0 || isNaN(usdcOutputAmount)) {
            console.warn('⚠️ Swap successful but invalid outputAmount after conversion:', {
              raw: swapResult.outputAmount,
              converted: usdcOutputAmount,
              isNaN: isNaN(usdcOutputAmount)
            });
            throw new Error('Swap completed but received invalid output amount. Please try again.');
          }

          finalAmount = usdcOutputAmount;
          
          console.log(`✅ Swap successful! Final amount for deposit: ${finalAmount} USDC (from ${amount} ${token.symbol})`);
          console.log('🔄 Swap completed successfully, proceeding to deposit execution...');
          
        } catch (swapError) {
          console.error('❌ Swap failed:', swapError);
          console.error('❌ Swap error details:', {
            errorType: typeof swapError,
            errorConstructor: swapError?.constructor?.name,
            errorMessage: swapError instanceof Error ? swapError.message : String(swapError),
            errorStack: swapError instanceof Error ? swapError.stack : undefined
          });
          throw new Error(`Failed to swap ${token.symbol} to USDC: ${swapError instanceof Error ? swapError.message : String(swapError)}`);
        }
      } else {
        console.log('💰 Token is USDC, proceeding with direct deposit');
      }
      
      // ✅ ENHANCED: Deposit with additional validation
      console.log('🔍 About to execute deposit - current state check');
      console.log('🔍 Final deposit validation:', {
        finalAmount,
        finalAmountType: typeof finalAmount,
        isPositive: finalAmount > 0,
        meetsMinimum: finalAmount >= 0.01,
        effectiveDriftServiceExists: !!effectiveDriftService
      });
      
      // Final validation before deposit
      if (finalAmount <= 0) {
        console.error('❌ Invalid deposit amount validation failed:', finalAmount);
        throw new Error('Invalid deposit amount: amount must be greater than 0');
      }
      
      if (finalAmount < 0.01) {
        console.error('❌ Minimum deposit amount validation failed:', finalAmount);
        throw new Error('Deposit amount too small: minimum 0.01 USDC required');
      }
      
      console.log(`💰 Executing Drift deposit: ${finalAmount} USDC`);
      console.log('🚀 Calling effectiveDriftService.deposit...');
      
      try {
        const txSig = await effectiveDriftService.deposit(finalAmount, 0, false);
        console.log('✅ Deposit transaction successful:', txSig);
        
        // ✅ CRITICAL FIX: Clear processing state immediately after deposit completes
        console.log('🔄 Clearing isProcessingDeposit state after deposit completion');
        setIsProcessingDeposit(false);
        
        // ✅ Start background balance refresh (non-blocking)
        console.log('🔄 Starting enhanced background balance refresh...');
        refreshAfterPerpOperation('deposit', amount, txSig).catch(error => {
          console.warn('⚠️ Background balance refresh failed (non-critical):', error);
          // This failure is non-critical, deposit was successful
        });
        
        console.log('🎉 handleDeposit completing successfully - returning true');
        return true;
      } catch (depositError) {
        console.error('❌ Drift deposit failed:', depositError);
        console.error('❌ Deposit error details:', {
          errorType: typeof depositError,
          errorConstructor: depositError?.constructor?.name,
          errorMessage: depositError instanceof Error ? depositError.message : String(depositError),
          finalAmount,
          effectiveDriftServiceStatus: !!effectiveDriftService
        });
                 throw depositError;
       }
    } catch (error) {
      console.error('❌ Error in handleDeposit:', error);
      console.log('🔍 Error details:', {
        errorType: typeof error,
        errorConstructor: error?.constructor?.name,
        errorMessage: error instanceof Error ? error.message : String(error),
        accountCreatedInThisSession
      });
      
      // Re-throw the original error to preserve simulation details for parsing
      throw error;
    } finally {
      // ✅ SAFETY: Ensure processing state is cleared even if something unexpected happens
      console.log('🔄 Finally block: Ensuring isProcessingDeposit is false');
      setIsProcessingDeposit(false);
    }
  }, [getActiveDriftService, hasPerpUserAccount, refreshAfterPerpOperation, dispatch, perpBalance, freeCollateral, signTransaction, walletAddress]);
  
  // Handle withdraw with token support
  const handleWithdraw = useCallback(async (usdAmount: number, token?: TokenInfo): Promise<boolean> => {
    console.log('🚀 handleWithdraw called with USD amount:', usdAmount, 'target token:', token?.symbol);
    
    // Get the single drift service instance
    const effectiveDriftService = getActiveDriftService();
    
    if (!effectiveDriftService || usdAmount <= 0) {
      console.error('❌ No drift service available or invalid amount');
      throw new Error('Trading service not available. Please try again.');
    }

    if (usdAmount > perpBalance) {
      throw new Error('Insufficient balance');
    }

    // Final readiness validation using unifiedDriftManager
    const managerStatus = unifiedDriftManager.getStatus();
    if (!managerStatus.isReady) {
      console.error('❌ UnifiedDriftManager not ready:', managerStatus);
      throw new Error('Trading service initializing. Please wait.');
    }

    console.log('🔄 Setting isProcessingWithdraw to true');
    setIsProcessingWithdraw(true);
    
    try {
      console.log('💸 Initiating withdrawal transaction...');
      // Withdraw USDC (spotMarketIndex 0 for USDC)
      const txSig = await effectiveDriftService.withdraw(usdAmount, 0, false);
      console.log('✅ Withdrawal transaction successful:', txSig);
      
      // Check if we need to swap USDC to target token
      const USDC_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
      
      if (token && token.address !== USDC_ADDRESS) {
        console.log('🔄 Target token is not USDC, need to swap after withdrawal:', token.symbol);
        
        if (!signTransaction || !walletAddress) {
          throw new Error('Wallet not connected for swap operation');
        }
        
        // Define USDC token info for the swap
        const usdcToken: TokenInfo = {
          address: USDC_ADDRESS,
          symbol: 'USDC',
          name: 'USDC',
          decimals: 6,
          logoURI: ''
        };
        
        try {
          // ✅ CRITICAL FIX: Perform the swap from USDC to target token using the correct withdrawn amount
          console.log(`🔄 Swapping ${usdAmount} USDC to ${token.symbol}...`);
          
          const swapResult = await JupiterService.executeSwap(
            usdcToken,
            token,
            usdAmount.toString(),
            new PublicKey(walletAddress),
            signTransaction
          );
          
          console.log('🔍 Withdraw swap result received:', {
            success: swapResult.success,
            signature: swapResult.signature,
            rawOutputAmount: swapResult.outputAmount,
            outputAmountType: typeof swapResult.outputAmount,
            inputAmount: usdAmount,
            targetToken: token.symbol
          });
          
          // ✅ ROBUST: Enhanced swap result validation for withdrawals
          if (swapResult && swapResult.success && swapResult.signature) {
            console.log('✅ Withdrawal swap was successful, processing output amount...');
            
            // Validate the output amount if provided
            if (swapResult.outputAmount && swapResult.outputAmount > 0) {
              const finalTokenAmount = swapResult.outputAmount / Math.pow(10, token.decimals);
              console.log(`✅ Swap successful! Received ${finalTokenAmount} ${token.symbol} for ${usdAmount} USDC`);
            } else {
              console.log(`✅ Swap successful! Transaction: ${swapResult.signature} (amount details not available)`);
            }
          } else if (swapResult && swapResult.success === false) {
            const errorMessage = swapResult.error instanceof Error ? swapResult.error.message : (swapResult.error || 'Swap failed');
            console.warn(`⚠️ Swap failed but withdrawal was successful: ${errorMessage}`);
            console.warn('⚠️ User will have USDC in their wallet instead of', token.symbol);
            // Don't throw error - withdrawal was successful even if swap failed
          } else {
            console.log('✅ Swap appears to have completed (no explicit error)');
          }
          
          console.log('🎯 Withdrawal swap processing completed, continuing with cleanup...');
          
        } catch (swapError) {
          console.error('❌ Swap failed after successful withdrawal:', swapError);
          console.error('❌ Withdrawal swap error details:', {
            errorType: typeof swapError,
            errorConstructor: swapError?.constructor?.name,
            errorMessage: swapError instanceof Error ? swapError.message : String(swapError),
            errorStack: swapError instanceof Error ? swapError.stack : undefined
          });
          // Even if swap fails, the withdrawal was successful, so don't throw error
          // The user will have USDC in their wallet
          console.warn('⚠️ Withdrawal successful but swap failed. User will have USDC in wallet.');
          // Continue with the rest of the function - don't let swap failure block the success flow
        }
      } else {
        console.log('💰 Target token is USDC, withdrawal complete without swap');
      }
      
      // ✅ CRITICAL FIX: Clear processing state immediately after all operations complete
      console.log('🔄 Clearing isProcessingWithdraw state after all operations complete');
      setIsProcessingWithdraw(false);
      
      // Start balance refresh in background - don't wait for it
      console.log('🔄 Starting background balance refresh...');
      refreshAfterPerpOperation('withdraw', usdAmount, txSig).catch(error => {
        console.warn('⚠️ Background balance refresh failed:', error);
        // Don't throw - this shouldn't affect the UI success state
      });
      
      console.log('🎉 handleWithdraw completing successfully - returning true');
      console.log('🔍 Final withdrawal state check before return - all operations completed');
      return true; // Return success immediately after transaction
    } catch (error) {
      console.error('❌ Error in handleWithdraw:', error);
      console.log('🔍 Error details:', {
        errorType: typeof error,
        errorConstructor: error?.constructor?.name,
        errorMessage: error instanceof Error ? error.message : String(error)
      });
      
      // Re-throw the original error to preserve simulation details for parsing
      throw error;
    } finally {
      // ✅ SAFETY: Ensure processing state is cleared even if something unexpected happens
      console.log('🔄 Finally block: Ensuring isProcessingWithdraw is false');
      setIsProcessingWithdraw(false);
    }
  }, [getActiveDriftService, perpBalance, refreshAfterPerpOperation, signTransaction, walletAddress]);
  
  // ✅ PERFORMANCE: Cleanup debounce timeout on unmount
  useEffect(() => {
    return () => {
      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current);
      }
    };
  }, []);
  
  return {
    perpBalance,
    perpBalanceLoading,
    hasPerpUserAccount,
    totalPortfolioValue: portfolioState.totalPortfolioValue || 0,
    refreshBalance,
    // Additional balance data from Redux state
    freeCollateral: freeCollateral,
    marginRequirement: 0, // These can be added to Redux state later if needed
    unrealizedPnl: 0,
    unrealizedFundingPnl: 0,
    // Processing states
    isProcessingDeposit,
    isProcessingWithdraw,
    // Actions
    handleDeposit,
    handleWithdraw,
    // Wallet balances
    walletBalances,
    // Individual token balances for easy access
    actualSolBalance,
    actualUsdcBalance,
    actualSendBalance,
    // Token prices for USD conversion
    solPrice,
    usdcPrice,
    sendPrice
  };
}; 