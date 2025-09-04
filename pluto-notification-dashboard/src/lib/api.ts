import axios from 'axios';

// Base API configuration
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
const WALLET_ADDRESS = process.env.NEXT_PUBLIC_DASHBOARD_WALLET_ADDRESS || 'FBLvTH1GytKfreNt3tkcQYbXjMmuTS1CHDHLEH5dexDZ';

// Authentication state
let authToken: string | null = null;

export const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    if (authToken) {
      config.headers.Authorization = `Bearer ${authToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle 401s and retry with auth
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && !authToken) {
      // Try to authenticate and retry the request
      try {
        await authenticateWallet();
        // Retry the original request with the new token
        const originalRequest = error.config;
        if (authToken) {
          originalRequest.headers.Authorization = `Bearer ${authToken}`;
          return api.request(originalRequest);
        }
      } catch (authError) {
        console.error('Failed to authenticate:', authError);
      }
    }
    return Promise.reject(error);
  }
);

// Authenticate with the server using simple-login
const authenticateWallet = async (): Promise<void> => {
  try {
    console.log('Attempting to authenticate wallet:', WALLET_ADDRESS.substring(0, 8) + '...');
    
    const response = await axios.post(`${API_BASE_URL}/api/auth/simple-login`, {
      walletAddress: WALLET_ADDRESS,
      provider: 'dashboard'
    });

    if (response.data.success) {
      authToken = response.data.accessToken;
      console.log('Dashboard authenticated successfully');
      console.log('Token expires in:', response.data.expiresIn, 'seconds');
    } else {
      throw new Error('Authentication response was not successful');
    }
  } catch (error) {
    console.error('Wallet authentication failed:', error);
    throw error;
  }
};

// Initialize authentication on app start
export const initializeAuth = async (): Promise<void> => {
  if (authToken) {
    console.log('Already authenticated, skipping...');
    return;
  }

  try {
    console.log('Initializing authentication...');
    await authenticateWallet();
    console.log('Authentication initialization complete');
  } catch (error) {
    console.error('Failed to initialize authentication:', error);
    throw error; // Re-throw to let AuthProvider handle the error
  }
};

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