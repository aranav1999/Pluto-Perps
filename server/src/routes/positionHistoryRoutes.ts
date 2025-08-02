import { Router, RequestHandler } from 'express';
import * as PositionHistoryController from '../controllers/positionHistoryController';

const router = Router();

// Position history management
router.post('/position-closed', PositionHistoryController.storeClosedPosition as unknown as RequestHandler);
router.get('/history/:walletAddress', PositionHistoryController.getPositionHistory as unknown as RequestHandler);
router.get('/stats/:walletAddress', PositionHistoryController.getTradingStats as unknown as RequestHandler);

export default router;