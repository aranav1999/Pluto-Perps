import express, { RequestHandler } from 'express';
import {
  submitSocialShare,
  getSocialShareStatus,
  getUserSocialShares,
  manualVerification
} from '../controllers/socialShareController';

const router = express.Router();

// Social share submission and tracking
router.post('/submit', submitSocialShare as unknown as RequestHandler);
router.get('/status/:shareId', getSocialShareStatus as unknown as RequestHandler);
router.get('/user/:userId', getUserSocialShares as unknown as RequestHandler);

// Admin verification
router.post('/admin/verify/:shareId', manualVerification as unknown as RequestHandler);

export default router;