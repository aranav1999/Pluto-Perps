import { Router, RequestHandler } from 'express';
import * as PositionHistoryController from '../controllers/positionHistoryController';

const router = Router();

// Position history management
router.post('/position-closed', PositionHistoryController.storeClosedPosition as unknown as RequestHandler);
router.get('/history/:userId', PositionHistoryController.getPositionHistory as unknown as RequestHandler);
router.get('/stats/:userId', PositionHistoryController.getTradingStats as unknown as RequestHandler);

export default router;