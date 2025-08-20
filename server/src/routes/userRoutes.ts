import express, { RequestHandler } from 'express';
import * as UserController from '../controllers/userController';
import { requireAuth, requireUserOwnership } from '../middleware/auth';
import { auditSensitive } from '../middleware/auditLogger';
import { strictLimiter } from '../middleware/rateLimiting';

const router = express.Router();

// Create or update a user - authentication will be required during the flow
router.post('/', UserController.createOrUpdateUser as unknown as RequestHandler);

// Get user orders from Drift Data API by accountId and market type
// GET /api/users/{accountId}/order/{marketFilter}?symbol=SOL-PERP (optional)
// marketFilter: spot, perp, or prediction
// Require auth and user ownership verification
router.get(
  '/:accountId/order/:marketFilter', 
  requireAuth,
  requireUserOwnership('accountId'),
  UserController.getUserOrdersByAccountId as unknown as RequestHandler
);

export default router; 