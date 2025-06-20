import express from 'express';
import * as SocialShareController from '../controllers/socialShareController';

const router = express.Router();

// Social share verification
router.post('/submit', SocialShareController.submitSocialShare);
router.get('/status/:shareId', SocialShareController.getSocialShareStatus);
router.get('/user/:userId', SocialShareController.getUserSocialShares);

// Admin endpoints
router.get('/admin/pending', SocialShareController.getPendingVerifications);
router.post('/admin/verify/:shareId', SocialShareController.manualVerification);

export default router;