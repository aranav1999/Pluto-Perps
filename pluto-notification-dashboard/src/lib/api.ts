import axios from 'axios';

// Base API configuration
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

export const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

// API Response types
export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  errors?: string[];
}

// Notification API methods
export const notificationApi = {
  // Get notification types
  getNotificationTypes: () => 
    api.get<ApiResponse<NotificationType[]>>('/notifications/types'),

  // Send notification to specific user
  sendToUser: (userId: string, notification: NotificationPayload) =>
    api.post<ApiResponse>(`/notifications/send/${userId}`, notification),

  // Send to multiple users
  sendToUsers: (data: { userIds: string[] } & NotificationPayload) =>
    api.post<ApiResponse>('/notifications/send-to-users', data),

  // Broadcast notification
  broadcast: (notification: BroadcastPayload) =>
    api.post<ApiResponse>('/notifications/broadcast', notification),

  // Get push token statistics
  getPushTokenStats: () =>
    api.get<ApiResponse<PushTokenStats>>('/notifications/push-token-stats'),

  // Get analytics
  getAnalytics: (userId?: string) =>
    api.get<ApiResponse<NotificationAnalytics>>('/notifications/analytics', {
      params: userId ? { userId } : undefined,
    }),

  // Create notification (admin)
  createNotification: (notification: CreateNotificationData) =>
    api.post<ApiResponse>('/notifications/create', notification),

  // Check delivery receipts
  checkReceipts: (receiptIds: string[]) =>
    api.post<ApiResponse<{ receipts: Record<string, any>; errors: string[] }>>('/notifications/check-receipts', {
      receiptIds,
    }),
};

// Type definitions
export interface NotificationType {
  id: string;
  name: string;
  category: string;
  display_name: string;
  description?: string;
  is_active: boolean;
  created_at: string;
}

export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, any>;
  sound?: 'default' | null;
  badge?: number;
  priority?: 'default' | 'normal' | 'high';
  channelId?: string;
  categoryId?: string;
  mutableContent?: boolean;
  ttl?: number;
}

export interface BroadcastPayload extends NotificationPayload {
  platform?: 'android' | 'ios';
  userIds?: string[];
  batchSize?: number;
  delayBetweenBatches?: number;
}

export interface CreateNotificationData {
  userId: string;
  typeName: string;
  title: string;
  message: string;
  data?: any;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  channel?: 'in_app' | 'push' | 'email' | 'sms';
  actionUrl?: string;
  expiresAt?: string;
}

export interface PushTokenStats {
  total_active: number;
  android_tokens: number;
  ios_tokens: number;
  unique_users: number;
}

export interface NotificationAnalytics {
  total_sent: number;
  total_read: number;
  total_clicked: number;
  read_rate: number;
  click_rate: number;
  categories: Record<string, {
    sent: number;
    read: number;
    clicked: number;
  }>;
}

// Screen options for deep linking
export const SCREEN_OPTIONS = [
  { value: 'MainTabs', label: 'Main App (Home)' },
  { value: 'HomeScreen', label: 'Home Screen' },
  { value: 'SwapScreen', label: 'Swap Screen' },
  { value: 'HistoryScreen', label: 'Transaction History' },
  { value: 'SearchScreen', label: 'Search' },
  { value: 'SendFundsScreen', label: 'Send Funds' },
  { value: 'WalletScreen', label: 'Wallet Overview' },
  { value: 'OnrampScreen', label: 'Buy Crypto (Onramp)' },
  { value: 'QrScannerScreen', label: 'QR Scanner' },
  { value: 'ReferralScreen', label: 'Referral Program' },
  { value: 'WalletCustomizeScreen', label: 'Wallet Settings' },
  { value: 'LeverageScreen', label: 'Leverage Trading' },
  { value: 'StopLossScreen', label: 'Stop Loss' },
  { value: 'PerpsScreen', label: 'Perpetuals Trading' },
  { value: 'Pumpfun', label: 'Pump.fun' },
  { value: 'LaunchedTokens', label: 'Launched Tokens' },
  { value: 'TokenMill', label: 'Token Mill' },
  { value: 'NftScreen', label: 'NFT Marketplace' },
  { value: 'MeteoraScreen', label: 'Meteora Protocol' },
  { value: 'LaunchlabsScreen', label: 'Raydium Launch Labs' },
  { value: 'WebViewScreen', label: 'Web View' },
  { value: 'BrowserScreen', label: 'In-App Browser' },
];

// Priority options
export const PRIORITY_OPTIONS = [
  { value: 'default', label: 'Default' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High Priority' },
];

// Platform options
export const PLATFORM_OPTIONS = [
  { value: 'all', label: 'All Platforms' },
  { value: 'ios', label: 'iOS Only' },
  { value: 'android', label: 'Android Only' },
];