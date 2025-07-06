import express, { RequestHandler } from 'express';
import { getWalletCustomization, saveWalletCustomization } from '../controllers/walletCustomizationController';

const router = express.Router();

/**
 * @route GET /api/wallet/health
 * @desc Health check for wallet customization endpoints
 * @access Public
 */
router.get('/health', (req, res) => {
  res.json({ success: true, message: 'Wallet customization API is working' });
});

/**
 * @route GET /api/wallet/customization/:walletAddress
 * @desc Get wallet customization data for a specific wallet address
 * @access Public
 */
router.get('/customization/:walletAddress', getWalletCustomization as unknown as RequestHandler);

/**
 * @route POST /api/wallet/customization
 * @desc Save wallet customization data
 * @access Public
 */
router.post('/customization', saveWalletCustomization as unknown as RequestHandler);

export default router; 