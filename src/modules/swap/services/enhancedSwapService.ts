/**
 * Enhanced Swap Service with Balance Refresh Integration
 * 
 * Wrapper around Jupiter service that includes unified balance refresh
 * after successful swap operations.
 */

import { JupiterService, JupiterSwapResponse } from './jupiterService';
import { balanceCoordinator } from '@/shared/services/balanceCoordinator';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { PublicKey, Transaction, VersionedTransaction } from '@solana/web3.js';
import { SwapCallback } from './tradeService';
import { AnalyticsService } from '@/shared/services/analyticsService';
import { store } from '@/shared/state/store';

interface EnhancedSwapOptions {
  inputToken: TokenInfo;
  outputToken: TokenInfo;
  inputAmount: string;
  walletPublicKey: PublicKey;
  signTransaction: (transaction: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>;
  callbacks?: SwapCallback;
  analytics?: AnalyticsService;
  outputUsdValue?: number;
  
  // ✅ NEW: Balance refresh options
  refreshOptions?: {
    skipRefresh?: boolean;
    priority?: 'high' | 'normal' | 'low';
    expectedSpotDelta?: number;
  };
}

interface EnhancedSwapResult extends JupiterSwapResponse {
  balanceRefreshResult?: {
    success: boolean;
    timestamp: number;
    error?: string;
  };
}

export class EnhancedSwapService {
  /**
   * Execute swap with automatic balance refresh
   */
  static async executeSwap(options: EnhancedSwapOptions): Promise<EnhancedSwapResult> {
    const {
      inputToken,
      outputToken,
      inputAmount,
      walletPublicKey,
      signTransaction,
      callbacks,
      analytics,
      outputUsdValue,
      refreshOptions = {}
    } = options;

    console.log('🚀 Enhanced swap execution starting', {
      inputToken: inputToken.symbol,
      outputToken: outputToken.symbol,
      inputAmount,
      refreshEnabled: !refreshOptions.skipRefresh
    });

    try {
      // ✅ Step 1: Execute the swap using Jupiter service
      const swapResult = await JupiterService.executeSwap(
        inputToken,
        outputToken,
        inputAmount,
        walletPublicKey,
        signTransaction,
        callbacks,
        analytics,
        outputUsdValue
      );

      // ✅ Step 2: If swap was successful, trigger balance refresh
      if (swapResult.success && swapResult.signature && !refreshOptions.skipRefresh) {
        console.log('✅ Swap successful, triggering balance refresh', {
          signature: swapResult.signature,
          inputToken: inputToken.symbol,
          outputToken: outputToken.symbol
        });

        try {
          // Get current wallet address from Redux
          const state = store.getState();
          const walletAddress = state.auth.address;

          if (walletAddress) {
            // Calculate expected balance change for validation
            const inputAmountNum = parseFloat(inputAmount);
            const expectedSpotDelta = refreshOptions.expectedSpotDelta || 0; // Usually neutral for swaps
            
            // Trigger coordinated balance refresh
            const refreshResult = await balanceCoordinator.refreshBalances(walletAddress, {
              source: 'swap',
              priority: refreshOptions.priority || 'high',
              forceRefresh: true,
              transactionSignature: swapResult.signature,
              expectedChange: {
                operation: `swap ${inputAmount} ${inputToken.symbol} -> ${outputToken.symbol}`,
                spotDelta: expectedSpotDelta
              }
            });

            console.log('✅ Balance refresh completed after swap', {
              success: refreshResult.success,
              timestamp: refreshResult.timestamp,
              source: refreshResult.source
            });

            return {
              ...swapResult,
              balanceRefreshResult: {
                success: refreshResult.success,
                timestamp: refreshResult.timestamp,
                error: refreshResult.error
              }
            };
          } else {
            console.warn('⚠️ No wallet address available for balance refresh after swap');
            
            return {
              ...swapResult,
              balanceRefreshResult: {
                success: false,
                timestamp: Date.now(),
                error: 'No wallet address available'
              }
            };
          }
        } catch (refreshError) {
          console.error('❌ Error during balance refresh after swap:', refreshError);
          
          // Don't fail the entire swap due to refresh error
          return {
            ...swapResult,
            balanceRefreshResult: {
              success: false,
              timestamp: Date.now(),
              error: refreshError instanceof Error ? refreshError.message : String(refreshError)
            }
          };
        }
      } else {
        console.log('⏭️ Skipping balance refresh', {
          swapSuccess: swapResult.success,
          hasSignature: !!swapResult.signature,
          skipRefresh: refreshOptions.skipRefresh
        });

        // Return original result without refresh
        return swapResult;
      }
    } catch (swapError) {
      console.error('❌ Enhanced swap execution failed:', swapError);
      throw swapError; // Re-throw swap errors as-is
    }
  }

  /**
   * Calculate USD value change from swap for balance validation
   */
  static calculateSwapUsdDelta(
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    inputAmount: string,
    outputAmount: number
  ): number {
    try {
      // Get token prices from Redux state
      const state = store.getState();
      const birdeyeTokens = state.portfolio.birdeyeData.tokens || [];

      // Find input token price
      const inputTokenData = birdeyeTokens.find(token => 
        token.address === inputToken.address || token.symbol === inputToken.symbol
      );
      const inputPrice = inputTokenData?.priceInUSD || 0;

      // Find output token price  
      const outputTokenData = birdeyeTokens.find(token => 
        token.address === outputToken.address || token.symbol === outputToken.symbol
      );
      const outputPrice = outputTokenData?.priceInUSD || 0;

      // Calculate USD values
      const inputAmountNum = parseFloat(inputAmount);
      const inputUsdValue = inputAmountNum * inputPrice;
      const outputUsdValue = outputAmount * outputPrice;

      // Net change (should be close to 0 for good swaps, negative for slippage)
      const usdDelta = outputUsdValue - inputUsdValue;

      console.log('💰 Swap USD delta calculation:', {
        inputToken: inputToken.symbol,
        inputAmount: inputAmountNum,
        inputPrice,
        inputUsdValue,
        outputToken: outputToken.symbol,
        outputAmount,
        outputPrice,
        outputUsdValue,
        usdDelta
      });

      return usdDelta;
    } catch (error) {
      console.warn('⚠️ Error calculating swap USD delta:', error);
      return 0; // Return neutral if calculation fails
    }
  }

  /**
   * Get swap impact on specific balance types
   */
  static getSwapBalanceImpact(
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    inputAmount: string,
    outputAmount: number
  ): {
    affectsPerpBalance: boolean;
    affectsSpotBalance: boolean;
    usdDelta: number;
  } {
    // Check if swap involves tokens that affect perp balance
    const perpTokens = ['USDC']; // Tokens commonly used for perp deposits
    const affectsPerpBalance = perpTokens.includes(inputToken.symbol) || perpTokens.includes(outputToken.symbol);
    
    // All swaps affect spot balance
    const affectsSpotBalance = true;
    
    // Calculate USD impact
    const usdDelta = this.calculateSwapUsdDelta(inputToken, outputToken, inputAmount, outputAmount);

    return {
      affectsPerpBalance,
      affectsSpotBalance,
      usdDelta
    };
  }
}

// ✅ Export for compatibility with existing code
export { JupiterService } from './jupiterService';
export type { JupiterSwapResponse } from './jupiterService';