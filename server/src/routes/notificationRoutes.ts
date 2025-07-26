import express, { RequestHandler } from 'express';
import {
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markAsClicked,
  markAllAsRead,
  getUserPreferences,
  updatePreference,
  getNotificationTypes,
  createNotification,
  getAnalytics,
  registerToken,
  removeToken,
  getPushTokenStats,
  sendNotificationToUser,
  broadcastNotification,
  sendNotificationToUsers,
  checkDeliveryReceipts
} from '../controllers/notificationController';

const router = express.Router();

// User notifications
router.get('/user/:userId', getUserNotifications as unknown as RequestHandler);
router.get('/user/:userId/unread-count', getUnreadCount as unknown as RequestHandler);
router.put('/:notificationId/read', markAsRead as unknown as RequestHandler);
router.put('/:notificationId/clicked', markAsClicked as unknown as RequestHandler);
router.put('/user/:userId/mark-all-read', markAllAsRead as unknown as RequestHandler);

// User preferences
router.get('/user/:userId/preferences', getUserPreferences as unknown as RequestHandler);
router.put('/user/:userId/preferences/:typeName', updatePreference as unknown as RequestHandler);

// Notification types
router.get('/types', getNotificationTypes as unknown as RequestHandler);

// Push token endpoints
router.post('/register-token', registerToken as unknown as RequestHandler);
router.post('/remove-token', removeToken as unknown as RequestHandler);

// Push notification endpoints
router.post('/send/:userId', sendNotificationToUser as unknown as RequestHandler);
router.post('/send-to-users', sendNotificationToUsers as unknown as RequestHandler);
router.post('/broadcast', broadcastNotification as unknown as RequestHandler);
router.post('/check-receipts', checkDeliveryReceipts as unknown as RequestHandler);

// Admin endpoints
router.post('/create', createNotification as unknown as RequestHandler);
router.get('/analytics', getAnalytics as unknown as RequestHandler);
router.get('/push-token-stats', getPushTokenStats as unknown as RequestHandler);

export default router; 