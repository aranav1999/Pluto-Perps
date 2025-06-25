import express, { RequestHandler } from 'express';
import {
  generateReferralLink,
  validateReferralCode,
  processReferralSignup,
  processFirstSwap,
  getUserReferralStats,
  getUserReferralHistory,
  getUserMysteryBoxes,
  unlockMysteryBox,
  claimMysteryBox,
  getReferralAnalytics,
  handleReferralWebRedirect,
  checkPendingReferral,
  trackReferralClick
} from '../controllers/referralController';

const router = express.Router();

// Referral link management
router.post('/generate-link', generateReferralLink as unknown as RequestHandler);
router.get('/validate/:code', validateReferralCode as unknown as RequestHandler);

// Web redirect handler (for TestFlight compatibility)
router.get('/web-redirect/:code', handleReferralWebRedirect as unknown as RequestHandler);

// Referral processing
router.post('/signup', processReferralSignup as unknown as RequestHandler);
router.post('/first-swap', processFirstSwap as unknown as RequestHandler);

// Automatic referral detection
router.post('/check-pending', checkPendingReferral as unknown as RequestHandler);

// Track referral click from web (for Next.js app)
router.post('/track-click', trackReferralClick as unknown as RequestHandler);

// User referral data
router.get('/stats/:userId', getUserReferralStats as unknown as RequestHandler);
router.get('/history/:userId', getUserReferralHistory as unknown as RequestHandler);

// Mystery boxes
router.get('/mystery-boxes/:userId', getUserMysteryBoxes as unknown as RequestHandler);
router.post('/mystery-boxes/:boxId/unlock', unlockMysteryBox as unknown as RequestHandler);
router.post('/mystery-boxes/:boxId/claim', claimMysteryBox as unknown as RequestHandler);

// Analytics (admin)
router.get('/analytics', getReferralAnalytics as unknown as RequestHandler);

export default router;