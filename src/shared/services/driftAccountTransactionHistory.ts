/**
 * Service for fetching drift account transaction history (deposits/withdrawals)
 */

import { driftTransactionService } from '@/shared/services/driftTransactionService';

export interface DriftAccountTransaction {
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

export interface DriftTransactionHistoryResult {
  success: boolean;
  transactions: DriftAccountTransaction[];
  error?: string;
}

class DriftAccountTransactionHistory {
  private cache: Map<string, { data: DriftAccountTransaction[]; timestamp: number }> = new Map();
  private readonly CACHE_DURATION = 30000; // 30 seconds

  /**
   * Fetch transaction history for a specific wallet and drift account
   */
  async fetchTransactionHistory(
    walletAddress: string,
    driftAccountAddress?: string,
    options?: {
      limit?: number;
      useCache?: boolean;
    }
  ): Promise<DriftTransactionHistoryResult> {
    try {
      console.log('📊 DriftAccountTransactionHistory: Fetching history for:', {
        wallet: walletAddress.substring(0, 8) + '...',
        driftAccount: driftAccountAddress?.substring(0, 8) + '...' || 'MISSING_DRIFT_ACCOUNT',
        isDriftAccountProvided: !!driftAccountAddress,
        limit: options?.limit || 50
      });

      // CRITICAL: Don't fetch if drift account address is not provided
      // This prevents fetching all transactions for a wallet when we should only show current drift account
      if (!driftAccountAddress) {
        console.warn('⚠️ DriftAccountTransactionHistory: No drift account address provided, returning empty result');
        return {
          success: true,
          transactions: []
        };
      }

      // Check cache first
      const cacheKey = `${walletAddress}_${driftAccountAddress || 'all'}`;
      if (options?.useCache !== false) {
        const cached = this.cache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < this.CACHE_DURATION) {
          console.log('✅ DriftAccountTransactionHistory: Using cached data');
          return { success: true, transactions: cached.data };
        }
      }

      // Fetch from API
      const result = await driftTransactionService.getTransactionHistory(
        walletAddress,
        {
          driftAccountAddress,
          limit: options?.limit || 50,
          // Order by newest first (server should handle this)
        }
      );

      console.log('📊 DriftAccountTransactionHistory: Raw API result:', {
        success: result.success,
        hasData: !!result.data,
        dataKeys: result.data ? Object.keys(result.data) : 'no data',
        transactionsType: result.data?.transactions ? typeof result.data.transactions : 'no transactions',
        transactionsLength: Array.isArray(result.data?.transactions) ? result.data.transactions.length : 'not array'
      });

      if (!result.success) {
        console.error('❌ DriftAccountTransactionHistory: API error:', result.error);
        return {
          success: false,
          transactions: [],
          error: result.error || 'Failed to fetch transaction history'
        };
      }

      // Extract transactions from nested response: result.data.transactions
      const transactions = result.data?.transactions || [];
      console.log('✅ DriftAccountTransactionHistory: Fetched', transactions.length, 'transactions');

      // Cache the result
      this.cache.set(cacheKey, {
        data: transactions as unknown as DriftAccountTransaction[],
        timestamp: Date.now()
      });

      return {
        success: true,
        transactions: transactions as unknown as DriftAccountTransaction[]
      };

    } catch (error: any) {
      console.error('❌ DriftAccountTransactionHistory: Fetch error:', error);
      return {
        success: false,
        transactions: [],
        error: error.message || 'Network error occurred'
      };
    }
  }

  /**
   * Convert drift transactions to Action format for history display
   */
  convertToActions(transactions: DriftAccountTransaction[]): any[] {
    // Safety check for undefined or invalid input
    if (!transactions || !Array.isArray(transactions)) {
      console.warn('⚠️ DriftAccountTransactionHistory: Invalid transactions data for conversion:', transactions);
      return [];
    }

    return transactions.map((tx, index) => {
      // Convert created_at to timestamp (milliseconds)
      const timestamp = new Date(tx.created_at).getTime();
      
      return {
        id: tx.id,
        signature: tx.transaction_signature,
        timestamp,
        type: 'drift_transaction',
        transactionType: 'drift_transaction',
        description: `${tx.transaction_type} - ${tx.amount_usdc} USDC`,
        source: 'Drift Protocol',
        // Store drift transaction data
        drift_transaction_data: {
          ...tx,
          // Add display properties
          transactionType: tx.transaction_type,
          amountUsdc: tx.amount_usdc,
          sourceTokenSymbol: tx.source_token_symbol,
          sourceAmount: tx.source_amount,
          isDepositWithdraw: true
        }
      };
    });
  }

  /**
   * Clear cache for a specific wallet
   */
  clearCache(walletAddress?: string): void {
    if (walletAddress) {
      // Clear specific wallet entries
      for (const key of this.cache.keys()) {
        if (key.startsWith(walletAddress)) {
          this.cache.delete(key);
        }
      }
    } else {
      // Clear all cache
      this.cache.clear();
    }
  }
}

// Export singleton instance
export const driftAccountTransactionHistory = new DriftAccountTransactionHistory();
export default driftAccountTransactionHistory;
