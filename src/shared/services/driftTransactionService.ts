/**
 * Client-side service for storing and retrieving drift account transactions
 */

import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { FinalAuthApiService } from './finalAuthApiService';

export interface DriftTransactionData {
  id: string;
  wallet_address: string;
  drift_account_address: string;
  transaction_type: 'deposit' | 'withdraw';
  amount_usdc: number;
  transaction_signature: string;
  source_token_symbol?: string;
  source_amount?: number;
  created_at: string;
}

// Interface for creating new transactions (camelCase for client convenience)
export interface CreateDriftTransactionData {
  walletAddress: string;
  driftAccountAddress: string;
  transactionType: 'deposit' | 'withdraw';
  amountUsdc: number;
  transactionSignature: string;
  sourceTokenSymbol?: string;
  sourceAmount?: number;
}

export interface DriftTransactionFilters {
  walletAddress?: string;
  driftAccountAddress?: string;
  transactionType?: 'deposit' | 'withdraw';
  limit?: number;
  offset?: number;
  startDate?: string;
  endDate?: string;
}

export interface DriftTransactionResponse {
  success: boolean;
  data?: {
    transactions: DriftTransactionData[];
    pagination?: {
      limit: number;
      offset: number;
      total: number;
    };
    stats?: {
      totalDeposits: number;
      totalWithdrawals: number;
      totalVolumeUsdc: number;
    };
  };
  error?: string;
  message?: string;
}

class DriftTransactionService {
  /**
   * Store a successful deposit or withdraw transaction
   */
  async storeTransaction(transactionData: CreateDriftTransactionData): Promise<DriftTransactionResponse> {
    try {
      console.log('📊 DriftTransactionService: Storing transaction:', {
        type: transactionData.transactionType,
        wallet: transactionData.walletAddress.substring(0, 8) + '...',
        driftAccount: transactionData.driftAccountAddress.substring(0, 8) + '...',
        amount: transactionData.amountUsdc,
        signature: transactionData.transactionSignature.substring(0, 8) + '...'
      });

      const response = await FinalAuthApiService.post('/api/drift/transactions/store', transactionData);
      const result = response.data;

      console.log('✅ DriftTransactionService: Transaction stored successfully:', result.data?.id);
      return {
        success: true,
        data: result.data,
        message: result.message
      };

    } catch (error: any) {
      console.error('❌ DriftTransactionService: Error storing transaction:', error);
      
      // Handle different error types
      if (error.response?.status === 401) {
        return {
          success: false,
          error: 'Authentication required',
          message: 'Please ensure you are logged in'
        };
      }
      
      const errorMessage = error.response?.data?.error || error.message || 'Network error occurred';
      return {
        success: false,
        error: errorMessage,
        message: error.response?.data?.message
      };
    }
  }

  /**
   * Get transaction history for a wallet
   */
  async getTransactionHistory(
    walletAddress: string, 
    filters?: Omit<DriftTransactionFilters, 'walletAddress'>
  ): Promise<DriftTransactionResponse> {
    try {
      console.log('📊 DriftTransactionService: Building API request', {
        walletAddress: walletAddress.substring(0, 8) + '...',
        driftAccountAddress: filters?.driftAccountAddress?.substring(0, 8) + '...' || 'NOT_PROVIDED',
        hasDriftAccountAddress: !!filters?.driftAccountAddress,
        filtersProvided: !!filters
      });

      const params = new URLSearchParams();
      
      if (filters?.driftAccountAddress) {
        params.append('driftAccountAddress', filters.driftAccountAddress);
        console.log('✅ DriftTransactionService: Added driftAccountAddress to query params');
      } else {
        console.warn('⚠️ DriftTransactionService: No driftAccountAddress provided - server will reject this request');
        return {
          success: false,
          error: 'Drift account address is required for transaction history',
          message: 'Cannot fetch transactions without drift account address'
        };
      }
      if (filters?.transactionType) {
        params.append('transactionType', filters.transactionType);
      }
      if (filters?.limit) {
        params.append('limit', filters.limit.toString());
      }
      if (filters?.offset) {
        params.append('offset', filters.offset.toString());
      }
      if (filters?.startDate) {
        params.append('startDate', filters.startDate);
      }
      if (filters?.endDate) {
        params.append('endDate', filters.endDate);
      }

      const queryString = params.toString();
      const url = `/api/drift/transactions/history/${walletAddress}${queryString ? `?${queryString}` : ''}`;

      const response = await FinalAuthApiService.get(url);
      return {
        success: true,
        data: response.data.data
      };

    } catch (error: any) {
      console.error('❌ DriftTransactionService: Error getting history:', error);
      
      if (error.response?.status === 401) {
        return {
          success: false,
          error: 'Authentication required',
          message: 'Please ensure you are logged in'
        };
      }
      
      const errorMessage = error.response?.data?.error || error.message || 'Network error occurred';
      return {
        success: false,
        error: errorMessage,
        message: error.response?.data?.message
      };
    }
  }

  /**
   * Get transaction statistics for a wallet
   */
  async getTransactionStats(
    walletAddress: string,
    filters?: { driftAccountAddress?: string; days?: number }
  ): Promise<DriftTransactionResponse> {
    try {
      const params = new URLSearchParams();
      
      if (filters?.driftAccountAddress) {
        params.append('driftAccountAddress', filters.driftAccountAddress);
      }
      if (filters?.days) {
        params.append('days', filters.days.toString());
      }

      const queryString = params.toString();
      const url = `/api/drift/transactions/stats/${walletAddress}${queryString ? `?${queryString}` : ''}`;

      const response = await FinalAuthApiService.get(url);
      return {
        success: true,
        data: response.data.data
      };

    } catch (error: any) {
      console.error('❌ DriftTransactionService: Error getting stats:', error);
      
      if (error.response?.status === 401) {
        return {
          success: false,
          error: 'Authentication required',
          message: 'Please ensure you are logged in'
        };
      }
      
      const errorMessage = error.response?.data?.error || error.message || 'Network error occurred';
      return {
        success: false,
        error: errorMessage,
        message: error.response?.data?.message
      };
    }
  }

  /**
   * Get a specific transaction by signature
   */
  async getTransactionBySignature(signature: string): Promise<DriftTransactionResponse> {
    try {
      const response = await FinalAuthApiService.get(`/api/drift/transactions/signature/${signature}`);
      return {
        success: true,
        data: response.data.data
      };

    } catch (error: any) {
      console.error('❌ DriftTransactionService: Error getting transaction:', error);
      
      if (error.response?.status === 401) {
        return {
          success: false,
          error: 'Authentication required',
          message: 'Please ensure you are logged in'
        };
      }
      
      const errorMessage = error.response?.data?.error || error.message || 'Network error occurred';
      return {
        success: false,
        error: errorMessage,
        message: error.response?.data?.message
      };
    }
  }

  /**
   * Get recent transactions for perps history integration
   */
  async getRecentTransactions(
    walletAddress: string,
    filters?: { driftAccountAddress?: string; limit?: number }
  ): Promise<DriftTransactionResponse> {
    try {
      const params = new URLSearchParams();
      
      if (filters?.driftAccountAddress) {
        params.append('driftAccountAddress', filters.driftAccountAddress);
      }
      if (filters?.limit) {
        params.append('limit', filters.limit.toString());
      }

      const queryString = params.toString();
      const url = `/api/drift/transactions/recent/${walletAddress}${queryString ? `?${queryString}` : ''}`;

      const response = await FinalAuthApiService.get(url);
      return {
        success: true,
        data: response.data.data
      };

    } catch (error: any) {
      console.error('❌ DriftTransactionService: Error getting recent transactions:', error);
      
      if (error.response?.status === 401) {
        return {
          success: false,
          error: 'Authentication required',
          message: 'Please ensure you are logged in'
        };
      }
      
      const errorMessage = error.response?.data?.error || error.message || 'Network error occurred';
      return {
        success: false,
        error: errorMessage,
        message: error.response?.data?.message
      };
    }
  }

  /**
   * Helper function to convert token price and calculate USDC amount
   */
  static calculateUsdcAmount(
    amount: number, 
    token: TokenInfo, 
    tokenPriceUsd: number
  ): number {
    if (token.symbol === 'USDC') {
      return amount; // Already in USDC
    }
    
    // Convert to USDC using current price
    return amount * tokenPriceUsd;
  }

  /**
   * Helper function to get drift account address from Redux state
   */
  static getDriftAccountAddress(): string | null {
    try {
      // Import store dynamically to avoid circular dependencies
      const { store } = require('@/shared/state/store');
      const state = store.getState();
      
      // Get drift account address from state
      // This would need to be adapted based on your actual state structure
      const driftAccount = state?.perpsPositions?.driftAccountAddress || 
                           state?.auth?.driftAccountAddress ||
                           state?.portfolio?.driftAccountAddress;
      
      return driftAccount || null;
    } catch (error) {
      console.error('❌ Failed to get drift account address from state:', error);
      return null;
    }
  }
}

// Export singleton instance
export const driftTransactionService = new DriftTransactionService();
export default driftTransactionService;
