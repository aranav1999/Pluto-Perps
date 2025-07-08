import express, { RequestHandler } from 'express';
import * as UserController from '../controllers/userController';

const router = express.Router();

// Create or update a user
router.post('/', UserController.createOrUpdateUser as unknown as RequestHandler);

// Get user orders from Drift Data API by accountId and market type
// GET /api/users/{accountId}/order/{marketFilter}?symbol=SOL-PERP (optional)
// marketFilter: spot, perp, or prediction
router.get('/:accountId/order/:marketFilter', UserController.getUserOrdersByAccountId as unknown as RequestHandler);

export default router; 