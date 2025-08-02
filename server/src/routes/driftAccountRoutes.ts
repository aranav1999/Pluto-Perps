import { Router, RequestHandler } from 'express';
import * as DriftAccountController from '../controllers/driftAccountController';

const router = Router();

// Drift account status management
router.post('/account-status', DriftAccountController.updateAccountStatus as unknown as RequestHandler);
router.get('/account/:walletAddress', DriftAccountController.getDriftAccount as unknown as RequestHandler);

export default router;