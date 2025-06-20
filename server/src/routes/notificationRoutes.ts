import express from 'express';
import * as NotificationController from '../controllers/notificationController';

const router = express.Router();

// User notifications
router.get('/user/:userId', NotificationController.getUserNotifications);
router.get('/user/:userId/unread-count', NotificationController.getUnreadCount);
router.put('/:notificationId/read', NotificationController.markAsRead);
router.put('/:notificationId/clicked', NotificationController.markAsClicked);
router.put('/user/:userId/mark-all-read', NotificationController.markAllAsRead);

// User preferences
router.get('/user/:userId/preferences', NotificationController.getUserPreferences);
router.put('/user/:userId/preferences/:typeName', NotificationController.updatePreference);

// Notification types
router.get('/types', NotificationController.getNotificationTypes);

// Admin endpoints
router.post('/create', NotificationController.createNotification);
router.get('/analytics', NotificationController.getNotificationAnalytics);

export default router; 