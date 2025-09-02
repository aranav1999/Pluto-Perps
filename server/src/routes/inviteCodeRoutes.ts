import express, { RequestHandler } from 'express';
import * as InviteCodeController from '../controllers/inviteCodeController';
import { requireAuth } from '../middleware/auth';

const router = express.Router();

// Validate an invite code and mark it as used
// POST /api/invite/validate
// Body: { code: string, walletAddress: string }
router.post('/validate', InviteCodeController.validateInviteCode as unknown as RequestHandler);

// Get invite code statistics (for admin/monitoring)
// GET /api/invite/stats
router.get('/stats', requireAuth, InviteCodeController.getInviteCodeStats as unknown as RequestHandler);

// Get all invite codes with pagination and filtering (admin endpoint)
// GET /api/invite/codes?page=1&limit=50&status=all|used|unused&search=CODE123
router.get('/codes', requireAuth, InviteCodeController.getAllInviteCodes as unknown as RequestHandler);

// Check if a wallet has already used an invite code
// GET /api/invite/check-usage?walletAddress=xxx
router.get('/check-usage', InviteCodeController.checkInviteCodeUsage as unknown as RequestHandler);

// Get or generate all 5 invite codes for authenticated user
// GET /api/invite/get-user-codes
router.get('/get-user-codes', requireAuth, InviteCodeController.getUserCodes as unknown as RequestHandler);

// Get authenticated user's invite code statistics
// GET /api/invite/user-stats  
router.get('/user-stats', requireAuth, InviteCodeController.getUserInviteStats as unknown as RequestHandler);

// Generate new invite codes (admin endpoint)
// POST /api/invite/generate
// Body: { count?: number } (defaults to 100, max 1000)
router.post('/generate', requireAuth, InviteCodeController.generateInviteCodes as unknown as RequestHandler);

export default router;