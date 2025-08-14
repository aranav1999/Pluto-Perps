import express, { RequestHandler } from 'express';
import * as WatchlistController from '../controllers/watchlistController';

const router = express.Router();

// Get user's watchlist
// GET /api/watchlist/:userId
router.get('/:userId', WatchlistController.getUserWatchlist as unknown as RequestHandler);

// Add token to watchlist
// POST /api/watchlist/add
router.post('/add', WatchlistController.addToWatchlist as unknown as RequestHandler);

// Remove token from watchlist
// DELETE /api/watchlist/remove
router.delete('/remove', WatchlistController.removeFromWatchlist as unknown as RequestHandler);

// Check if token is in watchlist
// GET /api/watchlist/check/:userId/:tokenAddress
router.get('/check/:userId/:tokenAddress', WatchlistController.checkTokenInWatchlist as unknown as RequestHandler);

export default router;