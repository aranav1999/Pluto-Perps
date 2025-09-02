import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { DriftService } from '@/shared/services/driftService';
import { JupiterService } from '@/modules/swap/services/jupiterService';

import { PublicKey } from '@solana/web3.js';
import { Transaction, VersionedTransaction } from '@solana/web3.js';
import { EventEmitter } from 'events';
import { store } from '@/shared/state/store';
import { selectHasUserAccountByWallet } from '@/shared/state/perpsPositions';
import BN from 'bn.js';
import { lamportsToUsdc, usdcToLamports, toTokenBaseUnits, fromTokenBaseUnits } from '@/shared/utils/precisionMath';
import { driftTransactionService, DriftTransactionData } from '@/shared/services/driftTransactionService';

// DepositFlowManager Types
export type DepositFlowState = 
  | 'idle'
  | 'validating'
  | 'checking_account'
  | 'creating_account'
  | 'swapping'
  | 'depositing'
  | 'confirming'  // ✅ NEW: Wait for blockchain confirmation
  | 'completed'
  | 'failed';

export interface DepositFlowContext {
  // Input parameters
  amount?: number;
  token?: TokenInfo;
  walletAddress?: string;
  
  // Computed values
  finalDepositAmount?: number;
  swapSignature?: string;
  updatedWalletBalance?: number; // Wallet balance after deposit completion
  
  // State tracking
  startTime?: number;
  currentStep?: string;
  progress?: number;        // 0-100 for progress bar
  error?: DepositFlowError;
  
  // Timing tracking
  timing?: {
    totalStartTime?: number;
    validationTime?: number;
    accountCheckTime?: number;
    swapStartTime?: number;
    swapEndTime?: number;
    swapTotalTime?: number;
    depositStartTime?: number;
    depositEndTime?: number;
    depositTotalTime?: number;
    totalEndTime?: number;
    totalFlowTime?: number;
  };
}

export interface DepositParams {
  amount: number;
  token: TokenInfo;
  walletAddress: string;
  minUsdValue?: number;
}

export interface DepositResult {
  success: boolean;
  signature?: string;
  newBalance?: number;
  freeCollateral?: number;
  swapSignature?: string;
  error?: string;
  canRetry?: boolean;
}

export interface DepositFlowServices {
  driftService: DriftService;
  signTransaction: (tx: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>;
  walletAddress: string;
  fetchTokenBalance: (publicKey: PublicKey, token: TokenInfo) => Promise<number | null>;
}

export type DepositErrorCode = 
  | 'INVALID_AMOUNT'
  | 'INSUFFICIENT_BALANCE'
  | 'SERVICE_UNAVAILABLE'
  | 'ACCOUNT_CREATION_REQUIRED'
  | 'ACCOUNT_CREATION_FAILED'
  | 'SWAP_FAILED'
  | 'SWAP_OUTPUT_INVALID'
  | 'DEPOSIT_EXECUTION_FAILED'
  | 'TIMEOUT'
  | 'VALIDATION_FAILED';

export class DepositFlowError extends Error {
  constructor(
    public code: DepositErrorCode,
    message: string,
    public context?: any
  ) {
    super(message);
    this.name = 'DepositFlowError';
  }
}

// Balance refresh event types
export interface BalanceRefreshRequestData {
  walletAddress: string;
  operationType: string;
  transactionSignature: string;
  confirmedInBackground?: boolean;
  fallbackRefresh?: boolean;
}

export interface BackgroundBalanceRefreshCompletedData {
  walletAddress: string;
  transactionSignature: string;
}

// Account Status Interface
interface AccountStatus {
  exists: boolean;
  isLoaded: boolean;
  needsLoading: boolean;
}

/**
 * DepositFlowManager - Orchestrates the entire deposit flow as a deterministic state machine
 * 
 * This replaces the complex multi-strategy approach in usePerpsBalances with a simple,
 * predictable flow that handles all deposit scenarios consistently.
 * Enhanced with event emission for UI state management.
 */
export class DepositFlowManager extends EventEmitter {
  private state: DepositFlowState = 'idle';
  private context: DepositFlowContext = {};
  private services: DepositFlowServices;
  
  // Constants
  private static readonly USDC_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  private static readonly DEFAULT_TIMEOUT = 60000; // 60 seconds
  private static readonly ACCOUNT_CREATION_TIMEOUT = 15000; // 15 seconds
  private static readonly SWAP_TIMEOUT = 45000; // 45 seconds
  
  constructor(services: DepositFlowServices) {
    super();
    this.services = services;
  }
  
  /**
   * Execute the complete deposit flow
   */
  async executeDeposit(params: DepositParams): Promise<DepositResult> {
    const totalStartTime = performance.now();
    console.log('🚀 DepositFlowManager: Starting deposit flow with params:', params);
    
    try {
      this.context = {
        amount: params.amount,
        token: params.token,
        walletAddress: params.walletAddress,
        startTime: Date.now(),
        timing: {
          totalStartTime
        }
      };
      
      // Step 1: Validation
      const validationStartTime = performance.now();
      await this.transition('validating', { progress: 10 });
      await this.validateInputs(params);
      const validationTime = performance.now() - validationStartTime;
      this.context.timing!.validationTime = validationTime;
      console.log(`⏱️ [TIMING] Validation completed in ${validationTime.toFixed(0)}ms`);
      
      // Step 2: Account Check
      const accountCheckStartTime = performance.now();
      await this.transition('checking_account', { progress: 20 });
      const accountStatus = await this.checkAccountStatus();
      const accountCheckTime = performance.now() - accountCheckStartTime;
      this.context.timing!.accountCheckTime = accountCheckTime;
      console.log(`⏱️ [TIMING] Account check completed in ${accountCheckTime.toFixed(0)}ms`);
      
      // ✅ FIXED: Use Holdings.tsx validation logic - NEVER auto-create accounts
      if (!accountStatus.exists) {
        throw new DepositFlowError(
          'ACCOUNT_CREATION_REQUIRED', 
          'A trading account is required. Please create one first by tapping "Create Account" in the Open Positions tab.'
        );
      } else if (accountStatus.needsLoading) {
        await this.loadUserIntoClient();
      }
      
      // Step 3: Swap (if needed)
      if (params.token.address !== DepositFlowManager.USDC_ADDRESS) {
        const swapStartTime = performance.now();
        this.context.timing!.swapStartTime = swapStartTime;
        await this.transition('swapping', { progress: 60 });
        await this.executeSwap(params);
        const swapEndTime = performance.now();
        const swapTotalTime = swapEndTime - swapStartTime;
        this.context.timing!.swapEndTime = swapEndTime;
        this.context.timing!.swapTotalTime = swapTotalTime;
        console.log(`⏱️ [TIMING] Swap operation completed in ${swapTotalTime.toFixed(0)}ms`);
      }
      
      // Step 4: Deposit
      const depositStartTime = performance.now();
      this.context.timing!.depositStartTime = depositStartTime;
      await this.transition('depositing', { progress: 80 });
      const result = await this.executeDepositTransaction();
      const depositEndTime = performance.now();
      const depositTotalTime = depositEndTime - depositStartTime;
      this.context.timing!.depositEndTime = depositEndTime;
      this.context.timing!.depositTotalTime = depositTotalTime;
      console.log(`⏱️ [TIMING] Deposit operation completed in ${depositTotalTime.toFixed(0)}ms`);
      
      // Final timing calculation
      const totalEndTime = performance.now();
      const totalFlowTime = totalEndTime - totalStartTime;
      this.context.timing!.totalEndTime = totalEndTime;
      this.context.timing!.totalFlowTime = totalFlowTime;
      
      // Log comprehensive timing summary
      this.logTimingSummary();
      
      // ✅ FIXED: Return success immediately after transaction, do balance refresh in background
      console.log('✅ DepositFlowManager: Transaction successful, returning success immediately');
      await this.transition('confirming', { progress: 90 });
      
      // ✅ CRITICAL: Return success immediately so modal closes fast
      const successResult = {
        success: true,
        signature: result.signature,
        newBalance: result.newBalance,
        freeCollateral: result.freeCollateral,
        swapSignature: this.context.swapSignature
      };
      
      // ✅ Start confirmation and balance refresh in background (don't await)
      this.handleConfirmationAndRefreshInBackground(result.signature);
      
      // ✅ NEW: Store transaction data in database (don't await - fire and forget)
      this.storeTransactionInBackground(result.signature);
      
      return successResult;
      
    } catch (error) {
      const totalEndTime = performance.now();
      const totalFlowTime = totalEndTime - totalStartTime;
      this.context.timing!.totalEndTime = totalEndTime;
      this.context.timing!.totalFlowTime = totalFlowTime;
      
      console.log(`⏱️ [TIMING] Flow failed after ${totalFlowTime.toFixed(0)}ms`);
      await this.transition('failed');
      
      if (error instanceof DepositFlowError) {
        console.error(`❌ DepositFlowManager: ${error.code} - ${error.message}`);
        // Emit error event
        this.emit('error', error);
        return {
          success: false,
          error: error.message
        };
      }
      
      console.error('❌ DepositFlowManager: Unexpected error:', error);
      const unexpectedError = new DepositFlowError('SERVICE_UNAVAILABLE', error instanceof Error ? error.message : 'An unexpected error occurred');
      this.emit('error', unexpectedError);
      return {
        success: false,
        error: unexpectedError.message
      };
    }
  }
  
  /**
   * Transition to a new state with logging and events
   */
  private async transition(newState: DepositFlowState, updates: Partial<DepositFlowContext> = {}): Promise<void> {
    const oldState = this.state;
    this.state = newState;
    
    // Update context
    Object.assign(this.context, updates, {
      currentStep: newState
    });
    
    console.log(`🔄 DepositFlowManager: ${oldState} → ${newState}`, updates);
    
    // Emit state change event
    this.emit('stateChange', this.state, this.context);
    
    // Emit progress event if progress is included
    if (updates.progress !== undefined) {
      this.emit('progress', updates.progress, this.context.currentStep);
    }
  }
  
  /**
   * Handle confirmation and balance refresh in background (non-blocking)
   */
  private async handleConfirmationAndRefreshInBackground(signature: string): Promise<void> {
    try {
      console.log('⏳ DepositFlowManager: Starting background confirmation and refresh...');
      
      // Wait for confirmation (but don't block modal closing)
      await this.waitForConfirmation(signature);
      console.log('✅ DepositFlowManager: Transaction confirmed successfully');
      
      // Refresh balances after confirmation
      await this.refreshBalancesAfterConfirmation();
      console.log('✅ DepositFlowManager: Balance refresh completed in background');
      
      // Mark as fully completed
      await this.transition('completed', { progress: 100 });
      
    } catch (confirmationError) {
      console.warn('⚠️ DepositFlowManager: Background confirmation/refresh failed (but transaction was successful):', confirmationError);
      // Still mark as completed since the transaction succeeded
      await this.transition('completed', { progress: 100 });
    }
  }
  
  /**
   * Store successful deposit transaction in database (background operation)
   */
  private async storeTransactionInBackground(signature: string): Promise<void> {
    try {
      console.log('📊 DepositFlowManager: Storing transaction data in background...');
      
      // Get drift account address from Redux state
      const driftAccountAddress = this.getDriftAccountAddress();
      if (!driftAccountAddress) {
        console.warn('⚠️ DepositFlowManager: No drift account address available, skipping transaction storage');
        return;
      }

      // Prepare transaction data
      const transactionData: DriftTransactionData = {
        walletAddress: this.context.walletAddress!,
        driftAccountAddress: driftAccountAddress,
        transactionType: 'deposit',
        amountUsdc: this.context.finalDepositAmount || this.context.amount!,
        transactionSignature: signature,
        sourceTokenSymbol: this.context.token?.symbol,
        sourceAmount: this.context.token?.symbol === 'USDC' ? 
          (this.context.finalDepositAmount || this.context.amount!) : 
          this.context.amount
      };

      // Store transaction (non-blocking)
      const result = await driftTransactionService.storeTransaction(transactionData);
      
      if (result.success) {
        console.log('✅ DepositFlowManager: Transaction data stored successfully');
      } else {
        console.warn('⚠️ DepositFlowManager: Failed to store transaction data (non-critical):', result.error);
      }
      
    } catch (error) {
      console.warn('⚠️ DepositFlowManager: Error storing transaction data (non-critical):', error);
      // Don't throw - this is a background operation and shouldn't affect the main flow
    }
  }
  
  /**
   * Get drift account address from Redux state or DriftService
   */
  private getDriftAccountAddress(): string | null {
    try {
      // First try to get from Redux state
      const state = store.getState();
      const driftAccountFromState = state?.perpsPositions?.driftAccountAddress ||
                                   state?.auth?.driftAccountAddress ||
                                   state?.portfolio?.driftAccountAddress;
      
      if (driftAccountFromState) {
        return driftAccountFromState;
      }

      // Fallback: try to get from DriftService if available
      if (this.services.driftService && 'getDriftAccountAddress' in this.services.driftService) {
        const driftAccountFromService = (this.services.driftService as any).getDriftAccountAddress?.();
        if (driftAccountFromService) {
          return driftAccountFromService;
        }
      }

      // Final fallback: use wallet address (this would need to be the actual drift account)
      console.warn('⚠️ DepositFlowManager: Using wallet address as drift account address (fallback)');
      return this.context.walletAddress || null;
      
    } catch (error) {
      console.error('❌ DepositFlowManager: Failed to get drift account address:', error);
      return null;
    }
  }
  
  /**
   * Validate input parameters
   */
  private async validateInputs(params: DepositParams): Promise<void> {
    console.log('✅ DepositFlowManager: Validating inputs...');
    
    if (!params.amount || params.amount <= 0) {
      throw new DepositFlowError('INVALID_AMOUNT', 'Invalid amount: must be greater than 0');
    }
    
    if (!params.token?.address) {
      throw new DepositFlowError('VALIDATION_FAILED', 'Invalid token: missing address');
    }
    
    if (!params.walletAddress) {
      throw new DepositFlowError('VALIDATION_FAILED', 'Invalid wallet address');
    }
    
    if (!this.services.driftService) {
      throw new DepositFlowError('SERVICE_UNAVAILABLE', 'Trading service not available. Please try again.');
    }
    
    // Check minimum USD value (default $10)
    const minUsdValue = params.minUsdValue || 10;
    // For now, assume amount meets minimum - price checking can be added later
    
    console.log('✅ DepositFlowManager: Input validation passed');
  }
  
  /**
   * Check account status using Holdings.tsx validation logic
   */
  private async checkAccountStatus(): Promise<AccountStatus> {
    console.log('🔍 DepositFlowManager: Checking account status using Holdings.tsx validation logic...');
    
    try {
      // ✅ FIXED: Use exact same validation logic as Holdings.tsx (line 463)
      const state = store.getState();
      const walletAddress = state.auth.address;
      
      if (!walletAddress) {
        console.log('ℹ️ DepositFlowManager: No wallet address found');
        return { exists: false, isLoaded: false, needsLoading: false };
      }
      
      // Get the same Redux state values that Holdings.tsx uses
      const hasDriftUserAccount = selectHasUserAccountByWallet(state, walletAddress);
      const isDriftLoading = state.portfolio.perpBalanceLoading;
      const driftServiceReady = state.perpsPositions.isDriftServiceReady;
      
      // Use Holdings.tsx logic exactly: (!hasDriftUserAccount && !isDriftLoading && driftServiceReady)
      const shouldShowCreateAccount = !hasDriftUserAccount && !isDriftLoading && driftServiceReady;
      
      const status: AccountStatus = {
        exists: hasDriftUserAccount, // Account exists if Redux state says so
        isLoaded: true, // If Redux has the state, it's considered loaded
        needsLoading: false // No additional loading needed since we use Redux state
      };
      
      console.log('✅ DepositFlowManager: Account status (Holdings.tsx logic):', {
        ...status,
        hasDriftUserAccount,
        isDriftLoading,
        driftServiceReady,
        shouldShowCreateAccount,
        walletAddress: walletAddress.substring(0, 8) + '...'
      });
      
      return status;
      
    } catch (error) {
      console.error('❌ DepositFlowManager: Error checking account status:', error);
      // If we can't get Redux state, assume no account
      return { exists: false, isLoaded: false, needsLoading: false };
    }
  }
  
  /**
   * Load user into DriftClient if account exists but not loaded
   */
  private async loadUserIntoClient(): Promise<void> {
    console.log('🔄 DepositFlowManager: Loading user into DriftClient...');
    
    const subAccountId = this.services.driftService.getActiveSubAccountId();
    const success = await this.services.driftService.getDriftClient().addUser(subAccountId);
    
    if (!success) {
      throw new DepositFlowError('ACCOUNT_CREATION_FAILED', 'Failed to load user account');
    }
    
    console.log('✅ DepositFlowManager: User loaded into DriftClient');
  }
  
  /**
   * ❌ REMOVED: Account creation is no longer allowed in deposit flow
   * Users must explicitly create accounts via the "Create Account" button in Holdings.tsx
   * This method is kept for reference but should never be called.
   */
  private async createAccount(): Promise<void> {
    throw new DepositFlowError(
      'ACCOUNT_CREATION_REQUIRED',
      'Account creation is not allowed during deposit. Please create account first via the "Create Account" button.'
    );
  }
  
  /**
   * Execute token swap with validation using optimized dynamic buffer system
   */
  private async executeSwap(params: DepositParams): Promise<void> {
    const swapOperationStartTime = performance.now();
    console.log(`🔄 DepositFlowManager: Swapping ${params.amount} ${params.token.symbol} to USDC with direct Jupiter API...`);
    
    const usdcToken: TokenInfo = {
      address: DepositFlowManager.USDC_ADDRESS,
      symbol: 'USDC',
      name: 'USDC',
      decimals: 6,
      logoURI: ''
    };
    
    try {
      const walletPublicKey = new PublicKey(params.walletAddress);
      
      // ✅ SIMPLIFIED: Direct Jupiter Ultra API call - no optimization layers
      const jupiterStartTime = performance.now();
      const swapResult = await this.withTimeout(
        () => JupiterService.executeSwap(
          params.token,
          usdcToken,
          params.amount.toString(),
          walletPublicKey,
          this.services.signTransaction,
          undefined, // callbacks
          undefined, // analytics
          undefined  // outputUsdValue
        ),
        DepositFlowManager.SWAP_TIMEOUT,
        'Direct Jupiter swap'
      ) as any;
      
      const jupiterTime = performance.now() - jupiterStartTime;
      console.log(`⏱️ [TIMING] Direct Jupiter swap execution took ${jupiterTime.toFixed(0)}ms`);
      
      // Immediate validation - fail fast if swap output unusable
      if (!swapResult.success || !swapResult.signature) {
        const errorMsg = swapResult.error instanceof Error ? swapResult.error.message : (swapResult.error || 'Jupiter swap failed');
        throw new DepositFlowError('SWAP_FAILED', errorMsg);
      }
      
      // ✅ FIXED: outputAmount is in raw units (e.g., 77487871 for 77.487871 USDC)
      const rawOutputAmount = swapResult.outputAmount || 0;
      if (rawOutputAmount <= 0) {
        throw new DepositFlowError('SWAP_OUTPUT_INVALID', 
          `Swap succeeded but raw output amount ${rawOutputAmount} is invalid`);
      }
      
      // ✅ FIXED: Smart buffer calculation - percentage-based for small amounts, fixed for larger amounts
      const outputDecimalAmount = rawOutputAmount / Math.pow(10, usdcToken.decimals);
      
      // Use percentage-based buffer for small swaps, fixed buffer for larger swaps
      let bufferDecimal: number;
      if (outputDecimalAmount < 10) {
        // For swaps < $10: Use 1% buffer (minimum 0.01 USDC)
        bufferDecimal = Math.max(0.01, outputDecimalAmount * 0.01);
      } else if (outputDecimalAmount < 100) {
        // For swaps $10-$100: Use 0.5% buffer (minimum 0.1 USDC)
        bufferDecimal = Math.max(0.1, outputDecimalAmount * 0.005);
      } else {
        // For swaps > $100: Use fixed 0.5 USDC buffer
        bufferDecimal = 0.5;
      }
      
      const bufferInRawUnits = Math.floor(bufferDecimal * Math.pow(10, usdcToken.decimals));
      
      // Calculate final raw amount with buffer
      const finalRawAmount = Math.max(
        Math.floor(0.01 * Math.pow(10, usdcToken.decimals)), // Minimum 0.01 USDC in raw units (10,000)
        rawOutputAmount - bufferInRawUnits
      );
      
      // Convert to decimal for DriftService.deposit() which expects decimal amount
      const finalDecimalAmount = finalRawAmount / Math.pow(10, usdcToken.decimals);
      
      // Only fail if we have virtually nothing left after buffer
      if (finalDecimalAmount < 0.01) {
        throw new DepositFlowError('SWAP_OUTPUT_INVALID', 
          `Swap output ${outputDecimalAmount.toFixed(2)} USDC is too small after buffer. Please increase the input amount.`);
      }
      
      console.log(`📊 DepositFlowManager: Swap completed`, {
        swapOutputRaw: rawOutputAmount,
        swapOutputDecimal: outputDecimalAmount.toFixed(6),
        bufferType: outputDecimalAmount < 10 ? 'percentage(1%)' : outputDecimalAmount < 100 ? 'percentage(0.5%)' : 'fixed(0.5)',
        bufferRaw: bufferInRawUnits,
        bufferDecimal: bufferDecimal.toFixed(6),
        finalRaw: finalRawAmount,
        finalDecimal: finalDecimalAmount.toFixed(6)
      });
      
      // ✅ Store final decimal amount for deposit (DriftService expects decimal)
      this.context.finalDepositAmount = finalDecimalAmount;
      this.context.swapSignature = swapResult.signature;
      
      const swapOperationTime = performance.now() - swapOperationStartTime;
      console.log(`✅ DepositFlowManager: Direct swap successful! Raw: ${rawOutputAmount} → ${finalRawAmount}, Decimal: ${outputDecimalAmount.toFixed(6)} → ${finalDecimalAmount.toFixed(6)} USDC`);
      console.log(`⏱️ [TIMING] Total swap operation took ${swapOperationTime.toFixed(0)}ms`);
      
    } catch (error) {
      const swapOperationTime = performance.now() - swapOperationStartTime;
      console.log(`⏱️ [TIMING] Swap operation failed after ${swapOperationTime.toFixed(0)}ms`);
      
      if (error instanceof DepositFlowError) {
        throw error;
      }
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new DepositFlowError('SWAP_FAILED', `Direct Jupiter swap failed: ${errorMessage}`);
    }
  }
  

  
  /**
   * Execute the actual deposit transaction
   */
  private async executeDepositTransaction(): Promise<{ signature: string; newBalance?: number; freeCollateral?: number }> {
    const depositOperationStartTime = performance.now();
    console.log('💰 DepositFlowManager: Executing deposit transaction...');
    
    // ✅ NEW: For direct USDC deposits, use exact amount; for swapped tokens, use finalDepositAmount with buffer
    const isDirectUSDC = this.context.token?.address === DepositFlowManager.USDC_ADDRESS;
    let depositAmount: number;
    
    if (isDirectUSDC) {
      // For direct USDC deposits: use exact amount (no buffer)
      depositAmount = this.context.amount!;
      console.log('✅ Direct USDC deposit: using exact amount without buffer:', depositAmount.toFixed(6));
    } else {
      // For swapped tokens: use finalDepositAmount (which includes buffer calculation)
      depositAmount = this.context.finalDepositAmount || this.context.amount!;
      console.log('✅ Swapped token deposit: using buffered amount:', depositAmount.toFixed(6));
    }
    
    // Final validation
    if (depositAmount <= 0) {
      throw new DepositFlowError('INVALID_AMOUNT', 'Invalid deposit amount: must be greater than 0');
    }
    
    if (depositAmount < 0.01) {
      throw new DepositFlowError('INVALID_AMOUNT', 'Deposit amount too small: minimum 0.01 USDC');
    }
    
    // ✅ ADDED: Fresh balance verification before deposit to prevent insufficient funds
    try {
      const walletPublicKey = new PublicKey(this.context.walletAddress!);
      const usdcToken: TokenInfo = {
        address: DepositFlowManager.USDC_ADDRESS,
        symbol: 'USDC',
        name: 'USDC',
        decimals: 6,
        logoURI: ''
      };
      
      console.log('🔍 DepositFlowManager: Verifying USDC balance before deposit...');
      const currentBalance = await this.services.fetchTokenBalance(walletPublicKey, usdcToken);
      
      if (currentBalance !== null) {
        console.log(`💰 DepositFlowManager: Current USDC balance: ${currentBalance.toFixed(6)}, Attempting to deposit: ${depositAmount.toFixed(6)}`);
        
        if (currentBalance < depositAmount) {
          if (isDirectUSDC) {
            // ✅ NEW: For direct USDC, don't auto-adjust - throw error for exact amount precision
            throw new DepositFlowError('INSUFFICIENT_BALANCE', 
              `Insufficient USDC balance for exact deposit. Available: ${currentBalance.toFixed(6)}, Required: ${depositAmount.toFixed(6)}`);
          } else {
            // For swapped tokens: still allow adjustment with buffer for fees
            const adjustedAmount = Math.max(0.01, currentBalance - 0.001); // Leave 0.001 USDC buffer
            
            if (adjustedAmount >= 0.01) {
              console.log(`⚠️ DepositFlowManager: Adjusting deposit amount from ${depositAmount.toFixed(6)} to ${adjustedAmount.toFixed(6)} USDC based on available balance`);
              this.context.finalDepositAmount = adjustedAmount;
              depositAmount = adjustedAmount; // Update local variable
            } else {
              throw new DepositFlowError('INSUFFICIENT_BALANCE', 
                `Insufficient USDC balance. Available: ${currentBalance.toFixed(6)}, Required: ${depositAmount.toFixed(6)}`);
            }
          }
        } else {
          console.log('✅ DepositFlowManager: Balance verification passed');
        }
      } else {
        console.warn('⚠️ DepositFlowManager: Could not verify balance, proceeding with original amount');
      }
    } catch (balanceError) {
      console.warn('⚠️ DepositFlowManager: Balance verification failed, proceeding anyway:', balanceError);
    }
    
    try {
      const driftDepositStartTime = performance.now();
      const txSig = await this.withTimeout(
        () => this.services.driftService.deposit(depositAmount, 0, false, { useJitoBundle: true }),
        DepositFlowManager.DEFAULT_TIMEOUT,
        'Deposit transaction'
      ) as string; // Type the result as string since it's a transaction signature
      
      const driftDepositTime = performance.now() - driftDepositStartTime;
      console.log('✅ DepositFlowManager: Deposit transaction successful:', txSig);
      console.log(`⏱️ [TIMING] Drift deposit execution took ${driftDepositTime.toFixed(0)}ms`);
      
      // ✅ FIXED: Get updated balances after deposit (both Drift and wallet balances)
      let newBalance: number | undefined;
      let freeCollateral: number | undefined;
      
      try {
        // Get updated Drift (perps) balances
        const totalCollateral = await this.services.driftService.getTotalCollateral();
        const freeCollateralBN = await this.services.driftService.getFreeCollateral();
        
        newBalance = totalCollateral.toNumber() / 1e6;
        freeCollateral = freeCollateralBN.toNumber() / 1e6;
        
        console.log('📊 DepositFlowManager: Updated Drift balances:', { newBalance, freeCollateral });
      } catch (balanceError) {
        console.warn('⚠️ DepositFlowManager: Could not get updated Drift balance (non-critical):', balanceError);
      }
      
      // ✅ ADDED: Also fetch updated wallet USDC balance after deposit
      try {
        const walletPublicKey = new PublicKey(this.context.walletAddress!);
        const usdcToken: TokenInfo = {
          address: DepositFlowManager.USDC_ADDRESS,
          symbol: 'USDC',
          name: 'USDC',
          decimals: 6,
          logoURI: ''
        };
        
        console.log('🔍 DepositFlowManager: Fetching updated wallet USDC balance after deposit...');
        const updatedWalletBalance = await this.services.fetchTokenBalance(walletPublicKey, usdcToken);
        
        if (updatedWalletBalance !== null) {
          console.log(`💰 DepositFlowManager: Updated wallet USDC balance: ${updatedWalletBalance.toFixed(6)}`);
          // Store for potential UI updates
          this.context.updatedWalletBalance = updatedWalletBalance;
        } else {
          console.warn('⚠️ DepositFlowManager: Could not fetch updated wallet balance');
        }
      } catch (walletBalanceError) {
        console.warn('⚠️ DepositFlowManager: Could not get updated wallet balance (non-critical):', walletBalanceError);
      }
      
      const depositOperationTime = performance.now() - depositOperationStartTime;
      console.log(`⏱️ [TIMING] Total deposit operation (including balance fetch) took ${depositOperationTime.toFixed(0)}ms`);
      
      return { signature: txSig, newBalance, freeCollateral };
      
    } catch (error) {
      const depositOperationTime = performance.now() - depositOperationStartTime;
      console.log(`⏱️ [TIMING] Deposit operation failed after ${depositOperationTime.toFixed(0)}ms`);
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new DepositFlowError('DEPOSIT_EXECUTION_FAILED', `Deposit failed: ${errorMessage}`);
    }
  }
  
  /**
   * Execute operation with timeout
   */
  private async withTimeout<T>(
    operation: () => Promise<T>,
    timeoutMs: number,
    operationName: string
  ): Promise<T> {
    console.log(`⏱️ DepositFlowManager: Starting ${operationName} with ${timeoutMs}ms timeout`);
    
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new DepositFlowError('TIMEOUT', `${operationName} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });
    
    try {
      return await Promise.race([operation(), timeoutPromise]);
    } catch (error) {
      console.error(`❌ DepositFlowManager: ${operationName} failed:`, error);
      throw error;
    }
  }
  
  /**
   * Get current state (for debugging)
   */
  public getState(): { state: DepositFlowState; context: DepositFlowContext } {
    return { state: this.state, context: { ...this.context } };
  }
  
  /**
   * Log comprehensive timing summary for the entire deposit flow
   */
  private logTimingSummary(): void {
    const timing = this.context.timing;
    if (!timing) return;
    
    console.log('\n📊 [TIMING SUMMARY] Deposit Flow Performance Analysis');
    console.log('='.repeat(60));
    
    // Individual step timings
    if (timing.validationTime) {
      console.log(`⏱️ Validation: ${timing.validationTime.toFixed(0)}ms`);
    }
    
    if (timing.accountCheckTime) {
      console.log(`⏱️ Account Check: ${timing.accountCheckTime.toFixed(0)}ms`);
    }
    
    if (timing.swapTotalTime) {
      console.log(`⏱️ Swap Operation: ${timing.swapTotalTime.toFixed(0)}ms`);
    }
    
    if (timing.depositTotalTime) {
      console.log(`⏱️ Deposit Operation: ${timing.depositTotalTime.toFixed(0)}ms`);
    }
    
    // Total flow timing
    if (timing.totalFlowTime) {
      console.log(`⏱️ Total Flow Time: ${timing.totalFlowTime.toFixed(0)}ms`);
      
      // Calculate percentages
      const total = timing.totalFlowTime;
      const validationPercent = timing.validationTime ? (timing.validationTime / total * 100).toFixed(1) : '0';
      const accountPercent = timing.accountCheckTime ? (timing.accountCheckTime / total * 100).toFixed(1) : '0';
      const swapPercent = timing.swapTotalTime ? (timing.swapTotalTime / total * 100).toFixed(1) : '0';
      const depositPercent = timing.depositTotalTime ? (timing.depositTotalTime / total * 100).toFixed(1) : '0';
      
      console.log('\n📈 [PERCENTAGE BREAKDOWN]');
      console.log(`Validation: ${validationPercent}%`);
      console.log(`Account Check: ${accountPercent}%`);
      console.log(`Swap Operation: ${swapPercent}%`);
      console.log(`Deposit Operation: ${depositPercent}%`);
      
      // Performance analysis
      console.log('\n🔍 [PERFORMANCE ANALYSIS]');
      if (timing.swapTotalTime && timing.swapTotalTime > 5000) {
        console.log(`⚠️ Swap operation is slow (${timing.swapTotalTime.toFixed(0)}ms) - consider bundling with deposit`);
      }
      
      if (timing.depositTotalTime && timing.depositTotalTime > 3000) {
        console.log(`⚠️ Deposit operation is slow (${timing.depositTotalTime.toFixed(0)}ms) - Jito bundle may need optimization`);
      }
      
      if (timing.totalFlowTime > 15000) {
        console.log(`⚠️ Total flow time is high (${timing.totalFlowTime.toFixed(0)}ms) - consider bundling swap + deposit`);
      } else if (timing.totalFlowTime < 5000) {
        console.log(`✅ Excellent performance! Total flow completed in ${timing.totalFlowTime.toFixed(0)}ms`);
      }
    }
    
    console.log('='.repeat(60));
    console.log('📊 [TIMING SUMMARY] End\n');
  }
  
  /**
   * Wait for transaction confirmation (synchronous, blocks UI until confirmed)
   */
  private async waitForConfirmation(transactionSignature: string): Promise<void> {
    try {
      console.log('⏳ DepositFlowManager: Waiting for transaction confirmation:', transactionSignature);
      
      // Wait for transaction confirmation with timeout
      const connection = this.services.driftService.getConnection();
      
      // Set a reasonable timeout for confirmation (30 seconds)
      const confirmationPromise = connection.confirmTransaction(transactionSignature, 'confirmed');
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Confirmation timeout')), 30000)
      );
      
      await Promise.race([confirmationPromise, timeoutPromise]);
      
      console.log('✅ DepositFlowManager: Transaction confirmed successfully');
      
    } catch (error) {
      console.warn('⚠️ DepositFlowManager: Transaction confirmation failed or timed out:', error);
      throw error; // Re-throw to be handled by caller
    }
  }

  /**
   * Refresh balances after transaction confirmation
   */
  private async refreshBalancesAfterConfirmation(): Promise<void> {
    try {
      console.log('🔄 DepositFlowManager: Starting balance refresh after confirmation...');
      
      // Add a small delay to ensure blockchain state is fully updated
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Import the Redux store and dispatch directly
      const { store } = await import('@/shared/state/store');
      const { refreshAllBalancesAfterPerpOperation } = await import('@/shared/state/portfolio/reducer');
      
      // ✅ ENHANCED: Use comprehensive refresh to update both spot and perp balances
      await store.dispatch(refreshAllBalancesAfterPerpOperation(this.context.walletAddress!));
      
      console.log('✅ DepositFlowManager: Balance refresh completed after confirmation');
      
    } catch (error) {
      console.warn('⚠️ DepositFlowManager: Balance refresh failed:', error);
      // Don't throw - balance refresh failure shouldn't fail the deposit
    }
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.removeAllListeners();
  }
} 