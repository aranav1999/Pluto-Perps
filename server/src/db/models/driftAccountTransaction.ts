import { SupabaseClient } from '@supabase/supabase-js';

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

export interface CreateDriftAccountTransactionData {
  wallet_address: string;
  drift_account_address: string;
  transaction_type: 'deposit' | 'withdraw';
  amount_usdc: number;
  transaction_signature: string;
  source_token_symbol?: string;
  source_amount?: number;
}

export interface DriftAccountTransactionFilters {
  wallet_address?: string;
  drift_account_address?: string;
  transaction_type?: 'deposit' | 'withdraw';
  limit?: number;
  offset?: number;
  start_date?: string;
  end_date?: string;
}

export interface DriftAccountTransactionStats {
  total_transactions: number;
  total_deposits: number;
  total_withdrawals: number;
  total_deposit_volume_usdc: number;
  total_withdrawal_volume_usdc: number;
  net_flow_usdc: number;
  first_transaction: string | null;
  last_transaction: string | null;
}

export class DriftAccountTransactionModel {
  private supabase: SupabaseClient;
  private tableName = 'drift_account_transactions';

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  /**
   * Create a new drift account transaction record
   */
  async createTransaction(transactionData: CreateDriftAccountTransactionData): Promise<DriftAccountTransaction> {
    const { data, error } = await this.supabase
      .from(this.tableName)
      .insert(transactionData)
      .select()
      .single();

    if (error) {
      console.error('Error creating drift account transaction:', error);
      throw new Error(`Failed to create drift account transaction: ${error.message}`);
    }

    return data;
  }

  /**
   * Get transaction history for a wallet or specific drift account
   */
  async getTransactionHistory(filters: DriftAccountTransactionFilters): Promise<DriftAccountTransaction[]> {
    let query = this.supabase
      .from(this.tableName)
      .select('*');

    // Apply filters
    if (filters.wallet_address) {
      query = query.eq('wallet_address', filters.wallet_address);
    }

    if (filters.drift_account_address) {
      query = query.eq('drift_account_address', filters.drift_account_address);
    }

    if (filters.transaction_type) {
      query = query.eq('transaction_type', filters.transaction_type);
    }

    if (filters.start_date) {
      query = query.gte('created_at', filters.start_date);
    }

    if (filters.end_date) {
      query = query.lte('created_at', filters.end_date);
    }

    // Apply ordering and pagination
    query = query.order('created_at', { ascending: false });

    if (filters.limit) {
      query = query.limit(filters.limit);
    }

    if (filters.offset) {
      query = query.range(filters.offset, filters.offset + (filters.limit || 50) - 1);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching drift account transaction history:', error);
      throw new Error(`Failed to fetch transaction history: ${error.message}`);
    }

    return data || [];
  }

  /**
   * Get transaction by signature
   */
  async getTransactionBySignature(signature: string): Promise<DriftAccountTransaction | null> {
    const { data, error } = await this.supabase
      .from(this.tableName)
      .select('*')
      .eq('transaction_signature', signature)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return null; // Transaction not found
      }
      console.error('Error fetching transaction by signature:', error);
      throw new Error(`Failed to fetch transaction: ${error.message}`);
    }

    return data;
  }

  /**
   * Check if transaction already exists
   */
  async transactionExists(signature: string): Promise<boolean> {
    const transaction = await this.getTransactionBySignature(signature);
    return transaction !== null;
  }

  /**
   * Get transaction statistics for a wallet or drift account
   */
  async getTransactionStats(filters: Pick<DriftAccountTransactionFilters, 'wallet_address' | 'drift_account_address' | 'start_date' | 'end_date'>): Promise<DriftAccountTransactionStats> {
    let query = this.supabase
      .from(this.tableName)
      .select('transaction_type, amount_usdc, created_at');

    // Apply filters
    if (filters.wallet_address) {
      query = query.eq('wallet_address', filters.wallet_address);
    }

    if (filters.drift_account_address) {
      query = query.eq('drift_account_address', filters.drift_account_address);
    }

    if (filters.start_date) {
      query = query.gte('created_at', filters.start_date);
    }

    if (filters.end_date) {
      query = query.lte('created_at', filters.end_date);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching transaction stats:', error);
      throw new Error(`Failed to fetch transaction stats: ${error.message}`);
    }

    const transactions = data || [];

    // Calculate statistics
    const stats: DriftAccountTransactionStats = {
      total_transactions: transactions.length,
      total_deposits: transactions.filter(t => t.transaction_type === 'deposit').length,
      total_withdrawals: transactions.filter(t => t.transaction_type === 'withdraw').length,
      total_deposit_volume_usdc: transactions
        .filter(t => t.transaction_type === 'deposit')
        .reduce((sum, t) => sum + parseFloat(t.amount_usdc.toString()), 0),
      total_withdrawal_volume_usdc: transactions
        .filter(t => t.transaction_type === 'withdraw')
        .reduce((sum, t) => sum + parseFloat(t.amount_usdc.toString()), 0),
      net_flow_usdc: 0,
      first_transaction: transactions.length > 0 ? 
        transactions.reduce((earliest, current) => 
          new Date(current.created_at) < new Date(earliest.created_at) ? current : earliest
        ).created_at : null,
      last_transaction: transactions.length > 0 ? 
        transactions.reduce((latest, current) => 
          new Date(current.created_at) > new Date(latest.created_at) ? current : latest
        ).created_at : null
    };

    // Calculate net flow (deposits minus withdrawals)
    stats.net_flow_usdc = stats.total_deposit_volume_usdc - stats.total_withdrawal_volume_usdc;

    return stats;
  }

  /**
   * Get recent transactions for display in perps history
   */
  async getRecentTransactions(
    wallet_address: string, 
    drift_account_address?: string, 
    limit: number = 20
  ): Promise<DriftAccountTransaction[]> {
    return this.getTransactionHistory({
      wallet_address,
      drift_account_address,
      limit,
      offset: 0
    });
  }

  /**
   * Get transaction count for a specific account
   */
  async getTransactionCount(filters: Pick<DriftAccountTransactionFilters, 'wallet_address' | 'drift_account_address' | 'transaction_type'>): Promise<number> {
    let query = this.supabase
      .from(this.tableName)
      .select('*', { count: 'exact', head: true });

    if (filters.wallet_address) {
      query = query.eq('wallet_address', filters.wallet_address);
    }

    if (filters.drift_account_address) {
      query = query.eq('drift_account_address', filters.drift_account_address);
    }

    if (filters.transaction_type) {
      query = query.eq('transaction_type', filters.transaction_type);
    }

    const { count, error } = await query;

    if (error) {
      console.error('Error counting transactions:', error);
      throw new Error(`Failed to count transactions: ${error.message}`);
    }

    return count || 0;
  }
}
