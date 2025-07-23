import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { DriftService } from '@/shared/services/driftService';
import { JupiterService } from '@/modules/swap/services/jupiterService';
import { PublicKey } from '@solana/web3.js';
import { Transaction, VersionedTransaction } from '@solana/web3.js';
import { EventEmitter } from 'events';

// DepositFlowManager Types
export type DepositFlowState = 
  | 'idle'
  | 'validating'
  | 'checking_account'
  | 'creating_account'
  | 'swapping'
  | 'depositing'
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
  accountCreated?: boolean;
  
  // State tracking
  startTime?: number;
  currentStep?: string;
  progress?: number;        // 0-100 for progress bar
  error?: DepositFlowError;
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
  accountCreated?: boolean;
  swapSignature?: string;
  error?: string;
  canRetry?: boolean;
}

export interface DepositFlowServices {
  driftService: DriftService;
  signTransaction: (tx: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>;
  walletAddress: string;
}

export type DepositErrorCode = 
  | 'INVALID_AMOUNT'
  | 'INSUFFICIENT_BALANCE'
  | 'SERVICE_UNAVAILABLE'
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
    try {
      console.log('🚀 DepositFlowManager: Starting deposit flow with params:', params);
      
      this.context = {
        amount: params.amount,
        token: params.token,
        walletAddress: params.walletAddress,
        startTime: Date.now()
      };
      
      await this.transition('validating', { progress: 10 });
      await this.validateInputs(params);
      
      await this.transition('checking_account', { progress: 20 });
      const accountStatus = await this.checkAccountStatus();
      
      if (!accountStatus.exists) {
        await this.transition('creating_account', { progress: 30 });
        await this.createAccount();
      } else if (accountStatus.needsLoading) {
        await this.loadUserIntoClient();
      }
      
      if (params.token.address !== DepositFlowManager.USDC_ADDRESS) {
        await this.transition('swapping', { progress: 60 });
        await this.executeSwap(params);
      }
      
      await this.transition('depositing', { progress: 80 });
      const result = await this.executeDepositTransaction();
      
      await this.transition('completed', { progress: 100 });
      
      return {
        success: true,
        signature: result.signature,
        newBalance: result.newBalance,
        freeCollateral: result.freeCollateral,
        accountCreated: this.context.accountCreated,
        swapSignature: this.context.swapSignature
      };
      
    } catch (error) {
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
   * Check account status with single strategy
   */
  private async checkAccountStatus(): Promise<AccountStatus> {
    console.log('🔍 DepositFlowManager: Checking account status...');
    
    try {
      // Single strategy: Try to get user, if fails then no account
      const user = this.services.driftService.getUser();
      const exists = await user.exists();
      const isLoaded = this.services.driftService.getDriftClient().hasUser(
        this.services.driftService.getActiveSubAccountId()
      );
      
      const status: AccountStatus = {
        exists,
        isLoaded,
        needsLoading: exists && !isLoaded
      };
      
      console.log('✅ DepositFlowManager: Account status:', status);
      return status;
      
    } catch (error) {
      // If we can't get user at all, account doesn't exist
      console.log('ℹ️ DepositFlowManager: No account found (unable to get user)');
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
   * Create new user account with timeout
   */
  private async createAccount(): Promise<void> {
    console.log('🔧 DepositFlowManager: Creating new account...');
    
    try {
      const result = await this.withTimeout(
        () => this.services.driftService.initializeUserAccount(),
        DepositFlowManager.ACCOUNT_CREATION_TIMEOUT,
        'Account creation'
      ) as any; // Type the result as any since it comes from external service
      
      if (!result?.userAccountTxSig) {
        throw new DepositFlowError('ACCOUNT_CREATION_FAILED', 'Account creation succeeded but no transaction signature returned');
      }
      
      this.context.accountCreated = true;
      console.log('✅ DepositFlowManager: Account created successfully:', result.userAccountTxSig);
      
    } catch (error) {
      if (error instanceof DepositFlowError && error.code === 'TIMEOUT') {
        throw new DepositFlowError('ACCOUNT_CREATION_FAILED', 'Account creation timed out. Please try again.');
      }
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // Handle known account creation errors
      if (errorMessage.includes('already in use') || errorMessage.includes('already exists')) {
        console.log('✅ DepositFlowManager: Account already exists, continuing...');
        return;
      }
      
      throw new DepositFlowError('ACCOUNT_CREATION_FAILED', `Failed to create account: ${errorMessage}`);
    }
  }
  
  /**
   * Execute token swap with validation
   */
  private async executeSwap(params: DepositParams): Promise<void> {
    console.log(`🔄 DepositFlowManager: Swapping ${params.amount} ${params.token.symbol} to USDC...`);
    
    const usdcToken: TokenInfo = {
      address: DepositFlowManager.USDC_ADDRESS,
      symbol: 'USDC',
      name: 'USDC',
      decimals: 6,
      logoURI: ''
    };
    
    try {
      const swapResult = await this.withTimeout(
        () => JupiterService.executeSwap(
          params.token,
          usdcToken,
          params.amount.toString(),
          new PublicKey(params.walletAddress),
          this.services.signTransaction
        ),
        DepositFlowManager.SWAP_TIMEOUT,
        'Token swap'
      ) as any; // Type the result as any since it comes from external service
      
      // Immediate validation - fail fast if swap output unusable
      if (!swapResult.success || !swapResult.signature) {
        const errorMsg = swapResult.error instanceof Error ? swapResult.error.message : (swapResult.error || 'Swap failed');
        throw new DepositFlowError('SWAP_FAILED', errorMsg);
      }
      
      const outputAmount = this.validateSwapOutput(swapResult, usdcToken);
      if (outputAmount <= 0) {
        throw new DepositFlowError('SWAP_OUTPUT_INVALID', 
          `Swap succeeded but output amount ${outputAmount} is invalid`);
      }
      
      // Store validated amount for deposit
      this.context.finalDepositAmount = outputAmount;
      this.context.swapSignature = swapResult.signature;
      
      console.log(`✅ DepositFlowManager: Swap successful! Final amount: ${outputAmount} USDC`);
      
    } catch (error) {
      if (error instanceof DepositFlowError) {
        throw error;
      }
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new DepositFlowError('SWAP_FAILED', `Token swap failed: ${errorMessage}`);
    }
  }
  
  /**
   * Validate swap output amount
   */
  private validateSwapOutput(swapResult: any, targetToken: TokenInfo): number {
    console.log('🔍 DepositFlowManager: Validating swap output...');
    
    if (!swapResult.outputAmount) {
      throw new DepositFlowError('SWAP_OUTPUT_INVALID', 'No output amount in swap result');
    }
    
    // Convert from base units to decimal
    const outputAmount = Number(swapResult.outputAmount) / Math.pow(10, targetToken.decimals);
    
    if (isNaN(outputAmount) || outputAmount <= 0) {
      throw new DepositFlowError('SWAP_OUTPUT_INVALID', 
        `Invalid output amount: ${outputAmount} (raw: ${swapResult.outputAmount})`);
    }
    
    // Check minimum amount
    if (outputAmount < 0.01) {
      throw new DepositFlowError('SWAP_OUTPUT_INVALID', 
        `Output amount too small: ${outputAmount} USDC (minimum: 0.01)`);
    }
    
    console.log('✅ DepositFlowManager: Swap output validated:', outputAmount);
    return outputAmount;
  }
  
  /**
   * Execute the actual deposit transaction
   */
  private async executeDepositTransaction(): Promise<{ signature: string; newBalance?: number; freeCollateral?: number }> {
    console.log('💰 DepositFlowManager: Executing deposit transaction...');
    
    const depositAmount = this.context.finalDepositAmount || this.context.amount!;
    
    // Final validation
    if (depositAmount <= 0) {
      throw new DepositFlowError('INVALID_AMOUNT', 'Invalid deposit amount: must be greater than 0');
    }
    
    if (depositAmount < 0.01) {
      throw new DepositFlowError('INVALID_AMOUNT', 'Deposit amount too small: minimum 0.01 USDC');
    }
    
    try {
      const txSig = await this.withTimeout(
        () => this.services.driftService.deposit(depositAmount, 0, false),
        DepositFlowManager.DEFAULT_TIMEOUT,
        'Deposit transaction'
      ) as string; // Type the result as string since it's a transaction signature
      
      console.log('✅ DepositFlowManager: Deposit transaction successful:', txSig);
      
      // Try to get updated balance (non-blocking)
      let newBalance: number | undefined;
      let freeCollateral: number | undefined;
      
      try {
        const totalCollateral = await this.services.driftService.getTotalCollateral();
        const freeCollateralBN = await this.services.driftService.getFreeCollateral();
        
        newBalance = totalCollateral.toNumber() / 1e6;
        freeCollateral = freeCollateralBN.toNumber() / 1e6;
        
        console.log('📊 DepositFlowManager: Updated balances:', { newBalance, freeCollateral });
      } catch (balanceError) {
        console.warn('⚠️ DepositFlowManager: Could not get updated balance (non-critical):', balanceError);
      }
      
      return { signature: txSig, newBalance, freeCollateral };
      
    } catch (error) {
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
   * Cleanup resources
   */
  cleanup(): void {
    this.removeAllListeners();
  }
} 