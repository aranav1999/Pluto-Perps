import { Transaction, VersionedTransaction, PublicKey } from '@solana/web3.js';
import { Buffer } from 'buffer';
import { ENDPOINTS, JUPITER_CONFIG } from '@/shared/config/constants';
import { SwapCallback } from '@/modules/swap/services/tradeService';
import { TokenInfo } from '@/modules/data-module';
import { AnalyticsService } from '@/shared/services/analyticsService';

// Jupiter Ultra API interfaces
interface JupiterUltraOrderResponse {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  swapMode: 'ExactIn' | 'ExactOut';
  slippageBps: number;
  priceImpactPct: string;
  routePlan: Array<{
    swapInfo: {
      ammKey: string;
      label: string;
      inputMint: string;
      outputMint: string;
      inAmount: string;
      outAmount: string;
      feeAmount: string;
      feeMint: string;
    };
    percent: number;
  }>;
  swapType: string;
  transaction: string | null;
  gasless: boolean;
  requestId: string;
  errorMessage?: string;
}

interface JupiterUltraExecuteResponse {
  status: 'Success' | 'Failed';
  signature?: string;
  code: number;
  error?: string;
}

// Legacy interface for backward compatibility
interface JupiterToken {
  address: string;
  decimals: number;
  name: string;
  symbol: string;
  logoURI?: string;
  tags?: string[];
}



export interface JupiterSwapResponse {
  success: boolean;
  signature?: string;
  error?: Error | string;
  inputAmount: number;
  outputAmount: number;
}

/**
 * JupiterService - Simple Jupiter Ultra API integration
 */
export class JupiterService {

  /**
   * Get order from Jupiter Ultra API
   */
  static async getOrder(options: {
      inputMint: string;
      outputMint: string;
      amount: string;
    taker: string;
  }): Promise<JupiterUltraOrderResponse> {
    console.log('[JupiterService] Getting Jupiter order...');
    
      const params = new URLSearchParams({
        inputMint: options.inputMint,
        outputMint: options.outputMint,
      amount: options.amount,
      taker: options.taker,
    });

    // Add referral account if configured
    if (JUPITER_CONFIG.referralAccount) {
          params.append('referralAccount', JUPITER_CONFIG.referralAccount);
          params.append('referralFee', JUPITER_CONFIG.referralFeeBps.toString());
      }
      
      const orderUrl = `${ENDPOINTS.jupiter.ultra.order}?${params.toString()}`;
      
      const response = await fetch(orderUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'x-api-key': JUPITER_CONFIG.apiKey,
        },
      });
      
      if (!response.ok) {
      const errorText = await response.text();
      throw new Error(this.formatUserFriendlyError(`Jupiter API Error (${response.status}): ${errorText}`));
    }

    const orderData: JupiterUltraOrderResponse = await response.json();
    
    if (!orderData.requestId || !orderData.outAmount) {
      throw new Error('Invalid order response from Jupiter API');
    }

    if (orderData.transaction === '' && orderData.errorMessage) {
      const originalError = `Jupiter route failed: ${orderData.errorMessage}`;
      const formattedError = this.formatUserFriendlyError(originalError);
      throw new Error(formattedError);
      }
      
      return orderData;
  }

  /**
   * Execute order on Jupiter Ultra API
   */
  static async executeOrder(
    signedTransaction: string,
    requestId: string
  ): Promise<JupiterUltraExecuteResponse> {
    console.log('[JupiterService] Executing Jupiter order...');
      
      const response = await fetch(ENDPOINTS.jupiter.ultra.execute, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': JUPITER_CONFIG.apiKey,
        },
      body: JSON.stringify({
        signedTransaction,
        requestId,
      }),
      });
      
      const executeData: JupiterUltraExecuteResponse = await response.json();
      
      if (!response.ok || executeData.status === 'Failed') {
      throw new Error(this.formatUserFriendlyError(`Swap execution failed: ${executeData.error || 'Unknown error'} (Code: ${executeData.code})`));
    }
      
      return executeData;
  }

  /**
   * Main swap execution method
   */
  static async executeSwap(
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    inputAmount: string,
    walletPublicKey: PublicKey,
    signTransaction: (transaction: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>,
    callbacks?: SwapCallback,
    analytics?: AnalyticsService,
    outputUsdValue?: number
  ): Promise<JupiterSwapResponse> {
    try {
      console.log('[JupiterService] Starting swap execution');
      console.log(`[JupiterService] ${inputAmount} ${inputToken.symbol} → ${outputToken.symbol}`);
      
      callbacks?.statusCallback?.('Getting swap quote...');
      
      // Convert to base units
      const inputLamports = this.toBaseUnits(inputAmount, inputToken.decimals);
      console.log(`[JupiterService] ${inputAmount} ${inputToken.symbol} = ${inputLamports} lamports`);
      
      // Get order from Jupiter
      const orderData = await this.getOrder({
          inputMint: inputToken.address,
          outputMint: outputToken.address,
          amount: Math.round(inputLamports).toString(),
          taker: walletPublicKey.toString()
        });
        
      console.log('[JupiterService] Order received:', {
        requestId: orderData.requestId,
        swapType: orderData.swapType,
        outAmount: orderData.outAmount,
        hasTransaction: !!orderData.transaction,
        gasless: orderData.gasless
      });

      // Handle gasless swaps (RFQ swaps)
      if (orderData.gasless === true && (!orderData.transaction || orderData.transaction === null)) {
        console.log('[JupiterService] Processing gasless RFQ swap');
        callbacks?.statusCallback?.('Processing RFQ swap...');
        
        const executeResponse = await this.executeOrder('', orderData.requestId);
        
        if (executeResponse.status === 'Success' && executeResponse.signature) {
          const rawOutputAmount = parseFloat(orderData.outAmount);
          
          callbacks?.statusCallback?.('Swap successful!');
          
          return {
            success: true,
            signature: executeResponse.signature,
            inputAmount: inputLamports,
            outputAmount: rawOutputAmount
          };
        } else {
          throw new Error(this.formatUserFriendlyError(`RFQ swap failed: ${executeResponse.error || 'Unknown error'}`));
        }
      }

      // Handle regular swaps that require transaction signing
      if (!orderData.transaction || orderData.transaction === '') {
        throw new Error(this.formatUserFriendlyError('Jupiter could not construct a valid transaction for this swap'));
      }

      console.log('[JupiterService] Processing regular swap with transaction signing');
      callbacks?.statusCallback?.('Preparing transaction...');

      // Deserialize the transaction
      const txBuffer = Buffer.from(orderData.transaction, 'base64');
      let transaction: Transaction | VersionedTransaction;
      
      try {
        transaction = VersionedTransaction.deserialize(new Uint8Array(txBuffer));
        console.log('[JupiterService] Deserialized as VersionedTransaction');
      } catch {
        transaction = Transaction.from(new Uint8Array(txBuffer));
        console.log('[JupiterService] Deserialized as legacy Transaction');
        
        if (!transaction.feePayer) {
          transaction.feePayer = walletPublicKey;
        }
      }

      callbacks?.statusCallback?.('Please approve the transaction...');
      
      // Sign the transaction
      const signedTransaction = await signTransaction(transaction);
      
      // Convert to base64
      const signedTransactionBase64 = Buffer.from(signedTransaction.serialize()).toString('base64');
      
      callbacks?.statusCallback?.('Executing swap...');
      
      // Execute the swap
        const executeResponse = await this.executeOrder(signedTransactionBase64, orderData.requestId);
        
      if (executeResponse.status === 'Success' && executeResponse.signature) {
        const rawOutputAmount = parseFloat(orderData.outAmount);
        
        callbacks?.statusCallback?.('Swap successful!');

                return {
                  success: true,
          signature: executeResponse.signature,
                  inputAmount: inputLamports,
                  outputAmount: rawOutputAmount
                };
      } else {
        throw new Error(this.formatUserFriendlyError(`Swap execution failed: ${executeResponse.error || 'Unknown error'}`));
      }
      
    } catch (error) {
      console.error('[JupiterService] Swap error:', error);
      
      const errorMessage = this.formatUserFriendlyError((error as Error)?.message || String(error));
      
          return {
        success: false,
        error: errorMessage,
        inputAmount: 0,
        outputAmount: 0
      };
    }
  }

  /**
   * Converts technical error messages into user-friendly messages
   */
  static formatUserFriendlyError(errorMessage: string): string {
    let cleanedError = errorMessage;
    
    // Remove common prefixes that add no value to user
    const prefixesToRemove = [
      'Jupiter route failed:',
      'Jupiter API Error:',
      'Swap execution failed:',
      'RFQ swap failed:'
    ];
    
    for (const prefix of prefixesToRemove) {
      if (cleanedError.toLowerCase().includes(prefix.toLowerCase())) {
        cleanedError = cleanedError.split(':').slice(1).join(':').trim();
        break;
      }
    }
    
    const lowerError = cleanedError.toLowerCase();
    
    // Insufficient balance errors - most specific first
    if (lowerError.includes('taker has insufficient input')) {
      return 'Insufficient SOL balance';
    }
    
    if (lowerError.includes('insufficient input') ||
        lowerError.includes('insufficient balance')) {
      return 'Insufficient balance';
    }
    
    // Route/liquidity errors
    if (lowerError.includes('no route found') || lowerError.includes('no routes')) {
      return 'Token not available for swap';
    }
    
    if (lowerError.includes('insufficient liquidity')) {
      return 'Not enough liquidity for this amount';
    }
    
    // Price impact errors
    if (lowerError.includes('price impact too high') || lowerError.includes('slippage')) {
      return 'Price impact too high, try smaller amount';
    }
    
    // Amount errors
    if (lowerError.includes('minimum amount') || lowerError.includes('amount too small')) {
      return 'Amount too small';
    }
    
    // Network/timeout errors
    if (lowerError.includes('timeout') || lowerError.includes('network') || lowerError.includes('connection')) {
      return 'Network error, please try again';
    }
    
    // Rate limiting
    if (lowerError.includes('rate limit') || lowerError.includes('too many requests')) {
      return 'Too many requests, please wait';
    }
    
    // Transaction errors
    if (lowerError.includes('transaction failed') || lowerError.includes('failed to land')) {
      return 'Transaction failed';
    }
    
    // Wallet/signing errors
    if (lowerError.includes('signing') || lowerError.includes('authorization') || lowerError.includes('wallet')) {
      return 'Wallet error, please try again';
    }
    
    // API errors
    if (lowerError.includes('jupiter api error')) {
      return 'Service temporarily unavailable';
    }
    
    // Default fallback for unknown errors
    if (cleanedError.length > 50) {
      return 'Swap failed, please try again';
    }
    
    return cleanedError;
  }

  /**
   * Converts a decimal amount to base units (e.g., SOL -> lamports)
   */
  static toBaseUnits(amount: string, decimals: number): number {
    const val = parseFloat(amount);
    if (isNaN(val)) return 0;
    return val * Math.pow(10, decimals);
  }
}