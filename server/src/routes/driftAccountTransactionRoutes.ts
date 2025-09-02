import { Router, RequestHandler } from 'express';
import {
  storeTransaction,
  getTransactionHistory,
  getTransactionStats,
  getTransactionBySignature,
  getRecentTransactions
} from '../controllers/driftAccountTransactionController';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { auditLog } from '../middleware/auditLogger';

const router = Router();

// Store a new deposit/withdraw transaction
// POST /api/drift/transactions/store
router.post('/store', 
  requireAuth, // Authentication required to store transactions
  auditLog('store_drift_transaction'),
  storeTransaction as RequestHandler
);

// Get transaction history for a wallet
// GET /api/drift/transactions/history/:walletAddress
router.get('/history/:walletAddress',
  requireAuth, // Authentication required to view transaction history
  auditLog('get_drift_transaction_history'),
  getTransactionHistory as RequestHandler
);

// Get transaction statistics for a wallet
// GET /api/drift/transactions/stats/:walletAddress
router.get('/stats/:walletAddress',
  requireAuth, // Authentication required to view transaction stats
  auditLog('get_drift_transaction_stats'),
  getTransactionStats as RequestHandler
);

// Get a specific transaction by signature
// GET /api/drift/transactions/signature/:signature
router.get('/signature/:signature',
  requireAuth, // Authentication required to view specific transactions
  auditLog('get_drift_transaction_by_signature'),
  getTransactionBySignature as RequestHandler
);

// Get recent transactions for perps history integration
// GET /api/drift/transactions/recent/:walletAddress
router.get('/recent/:walletAddress',
  requireAuth, // Authentication required to view recent transactions
  auditLog('get_recent_drift_transactions'),
  getRecentTransactions as RequestHandler
);

export default router;
