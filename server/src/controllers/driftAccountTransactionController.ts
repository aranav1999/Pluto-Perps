import { Request, Response } from 'express';
import { DriftAccountTransactionModel, CreateDriftAccountTransactionData } from '../db/models/driftAccountTransaction';
import supabase from '../db/supabase';

const driftAccountTransactionModel = new DriftAccountTransactionModel(supabase);

/**
 * Store a successful deposit or withdraw transaction
 * POST /api/drift/transactions/store
 */
export async function storeTransaction(req: Request, res: Response) {
  try {
    const {
      walletAddress,
      driftAccountAddress,
      transactionType,
      amountUsdc,
      transactionSignature,
      sourceTokenSymbol,
      sourceAmount
    } = req.body;

    // Validate required parameters
    if (!walletAddress || !driftAccountAddress || !transactionType || !amountUsdc || !transactionSignature) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: walletAddress, driftAccountAddress, transactionType, amountUsdc, transactionSignature'
      });
    }

    // Validate transaction type
    if (!['deposit', 'withdraw'].includes(transactionType)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid transactionType. Must be "deposit" or "withdraw"'
      });
    }

    // Validate amount
    if (typeof amountUsdc !== 'number' || amountUsdc <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid amountUsdc. Must be a positive number'
      });
    }

    // Check if transaction already exists
    const existingTransaction = await driftAccountTransactionModel.transactionExists(transactionSignature);
    if (existingTransaction) {
      return res.status(409).json({
        success: false,
        error: 'Transaction already recorded',
        message: 'This transaction signature has already been stored'
      });
    }

    console.log(`Storing ${transactionType} transaction for wallet ${walletAddress}: ${amountUsdc} USDC | Signature: ${transactionSignature}`);

    // Prepare transaction data
    const transactionData: CreateDriftAccountTransactionData = {
      wallet_address: walletAddress,
      drift_account_address: driftAccountAddress,
      transaction_type: transactionType as 'deposit' | 'withdraw',
      amount_usdc: amountUsdc,
      transaction_signature: transactionSignature,
      source_token_symbol: sourceTokenSymbol,
      source_amount: sourceAmount
    };

    // Store the transaction
    const storedTransaction = await driftAccountTransactionModel.createTransaction(transactionData);

    console.log(`✅ Successfully stored ${transactionType} transaction for ${walletAddress} | ID: ${storedTransaction.id}`);

    res.status(201).json({
      success: true,
      data: storedTransaction,
      message: `${transactionType.charAt(0).toUpperCase() + transactionType.slice(1)} transaction recorded successfully`
    });

  } catch (error: any) {
    console.error('Error in storeTransaction:', error);
    
    // Handle unique constraint violation (duplicate signature)
    if (error.message && error.message.includes('duplicate')) {
      return res.status(409).json({
        success: false,
        error: 'Transaction already recorded',
        message: 'This transaction signature has already been stored'
      });
    }

    res.status(500).json({
      success: false,
      error: 'Internal server error while storing transaction',
      message: error.message
    });
  }
}

/**
 * Get transaction history for a wallet or specific drift account
 * GET /api/drift/transactions/history/:walletAddress
 */
export async function getTransactionHistory(req: Request, res: Response) {
  try {
    const { walletAddress } = req.params;
    const {
      driftAccountAddress,
      transactionType,
      limit = '50',
      offset = '0',
      startDate,
      endDate
    } = req.query;

    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameter: walletAddress'
      });
    }

    console.log(`Fetching transaction history for wallet ${walletAddress}`, {
      walletAddress: walletAddress.substring(0, 8) + '...',
      driftAccountAddress: driftAccountAddress ? (driftAccountAddress as string).substring(0, 8) + '...' : 'NOT_PROVIDED',
      hasDriftAccountFilter: !!driftAccountAddress
    });

    // CRITICAL: Require drift account address for security
    // Without this, we would return ALL transactions for a wallet across all drift accounts
    if (!driftAccountAddress) {
      console.warn('⚠️ driftAccountTransactionController: No drift account address provided, this would return all wallet transactions');
      return res.status(400).json({
        success: false,
        error: 'driftAccountAddress parameter is required for transaction history',
        message: 'To protect user privacy, drift account address must be specified'
      });
    }

    // Parse and validate parameters
    const limitNum = Math.min(parseInt(limit as string) || 50, 100); // Max 100 records
    const offsetNum = parseInt(offset as string) || 0;

    // Validate transaction type if provided
    if (transactionType && !['deposit', 'withdraw'].includes(transactionType as string)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid transactionType. Must be "deposit" or "withdraw"'
      });
    }

    // Get transaction history
    const transactions = await driftAccountTransactionModel.getTransactionHistory({
      wallet_address: walletAddress,
      drift_account_address: driftAccountAddress as string,
      transaction_type: transactionType as 'deposit' | 'withdraw',
      limit: limitNum,
      offset: offsetNum,
      start_date: startDate as string,
      end_date: endDate as string
    });

    // Get total count for pagination
    const totalCount = await driftAccountTransactionModel.getTransactionCount({
      wallet_address: walletAddress,
      drift_account_address: driftAccountAddress as string,
      transaction_type: transactionType as 'deposit' | 'withdraw'
    });

    // Get statistics for the filtered data
    const stats = await driftAccountTransactionModel.getTransactionStats({
      wallet_address: walletAddress,
      drift_account_address: driftAccountAddress as string,
      start_date: startDate as string,
      end_date: endDate as string
    });

    res.status(200).json({
      success: true,
      data: {
        transactions,
        pagination: {
          limit: limitNum,
          offset: offsetNum,
          total: totalCount,
          totalPages: Math.ceil(totalCount / limitNum),
          hasNext: offsetNum + limitNum < totalCount,
          hasPrev: offsetNum > 0
        },
        stats,
        filters: {
          walletAddress,
          driftAccountAddress: driftAccountAddress || null,
          transactionType: transactionType || null,
          startDate: startDate || null,
          endDate: endDate || null
        }
      }
    });

  } catch (error: any) {
    console.error('Error in getTransactionHistory:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while fetching transaction history',
      message: error.message
    });
  }
}

/**
 * Get transaction statistics for a wallet or drift account
 * GET /api/drift/transactions/stats/:walletAddress
 */
export async function getTransactionStats(req: Request, res: Response) {
  try {
    const { walletAddress } = req.params;
    const { driftAccountAddress, days = '30' } = req.query;

    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameter: walletAddress'
      });
    }

    console.log(`Fetching transaction stats for wallet ${walletAddress}`);

    const daysNum = Math.min(parseInt(days as string) || 30, 365); // Max 1 year
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysNum);

    // Get statistics for the specified period
    const stats = await driftAccountTransactionModel.getTransactionStats({
      wallet_address: walletAddress,
      drift_account_address: driftAccountAddress as string,
      start_date: startDate.toISOString()
    });

    res.status(200).json({
      success: true,
      data: stats,
      period: {
        days: daysNum,
        startDate: startDate.toISOString(),
        endDate: new Date().toISOString()
      },
      filters: {
        walletAddress,
        driftAccountAddress: driftAccountAddress || null
      }
    });

  } catch (error: any) {
    console.error('Error in getTransactionStats:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while fetching transaction stats',
      message: error.message
    });
  }
}

/**
 * Get a specific transaction by signature
 * GET /api/drift/transactions/signature/:signature
 */
export async function getTransactionBySignature(req: Request, res: Response) {
  try {
    const { signature } = req.params;

    if (!signature) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameter: signature'
      });
    }

    console.log(`Fetching transaction by signature: ${signature}`);

    const transaction = await driftAccountTransactionModel.getTransactionBySignature(signature);

    if (!transaction) {
      return res.status(404).json({
        success: false,
        error: 'Transaction not found',
        message: 'No transaction found with the provided signature'
      });
    }

    res.status(200).json({
      success: true,
      data: transaction
    });

  } catch (error: any) {
    console.error('Error in getTransactionBySignature:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while fetching transaction',
      message: error.message
    });
  }
}

/**
 * Get recent transactions for perps history integration
 * GET /api/drift/transactions/recent/:walletAddress
 */
export async function getRecentTransactions(req: Request, res: Response) {
  try {
    const { walletAddress } = req.params;
    const { driftAccountAddress, limit = '20' } = req.query;

    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameter: walletAddress'
      });
    }

    const limitNum = Math.min(parseInt(limit as string) || 20, 50); // Max 50 recent transactions

    console.log(`Fetching recent transactions for wallet ${walletAddress}`);

    const transactions = await driftAccountTransactionModel.getRecentTransactions(
      walletAddress,
      driftAccountAddress as string,
      limitNum
    );

    res.status(200).json({
      success: true,
      data: transactions,
      count: transactions.length
    });

  } catch (error: any) {
    console.error('Error in getRecentTransactions:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while fetching recent transactions',
      message: error.message
    });
  }
}
