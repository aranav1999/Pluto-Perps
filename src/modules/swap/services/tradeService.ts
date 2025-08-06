import { Connection, Transaction, VersionedTransaction, PublicKey } from '@solana/web3.js';
import { TokenInfo } from '../../data-module/types/tokenTypes';
import { EnhancedSwapService } from './enhancedSwapService';
import { AnalyticsService } from '@/shared/services/analyticsService';

export type SwapProvider = 'Jupiter';

export interface TradeResponse {
  success: boolean;
  signature?: string;
  error?: Error | string;
  inputAmount: number;
  outputAmount: number;
}

export interface SwapCallback {
  statusCallback: (status: string) => void;
  isComponentMounted?: () => boolean;
}

/**
 * TradeService - Service for executing Jupiter token swaps
 */
export class TradeService {
  /**
   * Executes a token swap using Jupiter with Privy signTransaction and Jupiter Ultra execute endpoint
   */
  static async executeSwap(
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    inputAmount: string,
    walletPublicKey: PublicKey,
    signTransaction: (transaction: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>,
    callbacks?: SwapCallback,
    provider: SwapProvider = 'Jupiter',
    options?: {
      slippage?: number;
      outputUsdValue?: number; // USD value from swap screen
    },
    analytics?: AnalyticsService
  ): Promise<TradeResponse> {
    console.log(`[TradeService] 🚀 executeSwap called with provider: ${provider}`);
    try {
      let swapResponse: TradeResponse;

      // ✅ NEW: Use EnhancedSwapService for swaps with balance refresh
      console.log('[TradeService] 🚀 Using EnhancedSwapService for swap with balance refresh');
      swapResponse = await EnhancedSwapService.executeSwap({
        inputToken,
        outputToken,
        inputAmount,
        walletPublicKey,
        signTransaction,
        callbacks,
        analytics,
        outputUsdValue: options?.outputUsdValue,
        refreshOptions: {
          priority: 'high', // High priority for immediate UI updates
          expectedSpotDelta: EnhancedSwapService.calculateSwapUsdDelta(
            inputToken,
            outputToken,
            inputAmount,
            0 // Will be calculated inside the service
          )
        }
      });
      console.log('[TradeService] ✅ Enhanced swap response:', JSON.stringify(swapResponse));
      
      return swapResponse;
    } catch (err: any) {
      console.error(`[TradeService] ❌ Trade error:`, err);
      
      return {
        success: false,
        error: err,
        inputAmount: 0,
        outputAmount: 0
      };
    }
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