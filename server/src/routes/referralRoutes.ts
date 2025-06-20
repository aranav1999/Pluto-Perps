import express from 'express';
import * as ReferralController from '../controllers/referralController';

const router = express.Router();

// Referral link management
router.post('/generate-link', ReferralController.generateReferralLink);
router.get('/validate/:code', ReferralController.validateReferralCode);

// Referral processing
router.post('/signup', ReferralController.processReferralSignup);
router.post('/first-swap', ReferralController.processFirstSwap);

// User referral data
router.get('/stats/:userId', ReferralController.getUserReferralStats);
router.get('/history/:userId', ReferralController.getUserReferralHistory);

// Mystery boxes
router.get('/mystery-boxes/:userId', ReferralController.getUserMysteryBoxes);
router.post('/mystery-boxes/:boxId/unlock', ReferralController.unlockMysteryBox);
router.post('/mystery-boxes/:boxId/claim', ReferralController.claimMysteryBox);

// Analytics (admin)
router.get('/analytics', ReferralController.getReferralAnalytics);

export default router;