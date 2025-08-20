import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, AxiosError } from 'axios';
import { SERVER_URL } from '@env';
import { SimpleJwtService } from './simpleJwtService';

/**
 * Final Authentication API Service
 * 
 * Simple JWT-based API service that works the same for all users
 * - Automatically gets JWT token based on wallet address
 * - No wallet signing required
 * - Works for existing and new users identically
 */
class FinalAuthApiService {
  private static instance: AxiosInstance | null = null;

  /**
   * Get or create axios instance with simple JWT auth
   */
  private static getInstance(): AxiosInstance {
    if (!this.instance) {
      this.instance = axios.create({
        baseURL: SERVER_URL,
        timeout: 30000,
      });

      // Request interceptor - add JWT token
      this.instance.interceptors.request.use(
        async (config) => {
          try {
            console.log('[FinalAuthAPI] Making request to:', config.url);
            const token = await SimpleJwtService.getToken();
            if (token) {
              config.headers.Authorization = `Bearer ${token}`;
              console.log('[FinalAuthAPI] ✅ Added JWT token to request:', token.substring(0, 50) + '...');
            } else {
              console.log('[FinalAuthAPI] ⚠️ No token available - request will be unauthenticated');
              console.log('[FinalAuthAPI] Request URL:', config.url);
              console.log('[FinalAuthAPI] This request will likely fail with 401');
            }
          } catch (error) {
            console.error('[FinalAuthAPI] ❌ Error getting token:', error);
          }

          return config;
        },
        (error) => {
          return Promise.reject(error);
        }
      );

      // Response interceptor - handle auth errors
      this.instance.interceptors.response.use(
        (response) => {
          return response;
        },
        async (error: AxiosError) => {
          const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };

          // Handle 401 errors by clearing token and retrying once
          if (error.response?.status === 401 && !originalRequest._retry) {
            console.log('[FinalAuthAPI] ❌ 401 Unauthorized error - clearing token and retrying...');
            console.log('[FinalAuthAPI] Original request URL:', originalRequest.url);
            console.log('[FinalAuthAPI] Error response:', error.response?.data);
            
            originalRequest._retry = true;
            
            // Clear the cached token
            await SimpleJwtService.clearToken();
            console.log('[FinalAuthAPI] Cleared cached token');
            
            // Try to get a fresh token
            const newToken = await SimpleJwtService.getToken();
            if (newToken && originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
              console.log('[FinalAuthAPI] ✅ Got fresh token - retrying request:', newToken.substring(0, 50) + '...');
              return this.instance!.request(originalRequest);
            } else {
              console.error('[FinalAuthAPI] ❌ Failed to get fresh token for retry');
              console.error('[FinalAuthAPI] This usually means user is not logged in or session creation failed');
            }
          }

          return Promise.reject(error);
        }
      );
    }

    return this.instance;
  }

  /**
   * Make authenticated GET request
   */
  static async get<T = any>(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    return this.getInstance().get(url, config);
  }

  /**
   * Make authenticated POST request
   */
  static async post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    return this.getInstance().post(url, data, config);
  }

  /**
   * Make authenticated PUT request
   */
  static async put<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    return this.getInstance().put(url, data, config);
  }

  /**
   * Make authenticated DELETE request
   */
  static async delete<T = any>(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    return this.getInstance().delete(url, config);
  }

  /**
   * Reset the instance
   */
  static resetInstance(): void {
    this.instance = null;
  }

  /**
   * Check if authentication is ready
   */
  static async isAuthenticated(): Promise<boolean> {
    return await SimpleJwtService.hasValidToken();
  }

  /**
   * Initialize authentication on app startup
   * Checks if token exists, creates new session if needed
   */
  static async initializeAuth(): Promise<boolean> {
    try {
      console.log('[FinalAuthAPI] Initializing authentication...');
      
      // This will check for valid token or create new session if needed
      const token = await SimpleJwtService.getToken();
      
      if (token) {
        console.log('[FinalAuthAPI] ✅ Authentication initialized successfully');
        return true;
      } else {
        console.log('[FinalAuthAPI] ⚠️ Authentication initialization failed - no wallet address or session creation failed');
        return false;
      }
    } catch (error) {
      console.error('[FinalAuthAPI] Error initializing authentication:', error);
      return false;
    }
  }

  /**
   * Get current session information for debugging
   */
  static async getSessionInfo() {
    return await SimpleJwtService.getSessionInfo();
  }

  /**
   * Force refresh authentication
   */
  static async refreshAuth(): Promise<boolean> {
    try {
      console.log('[FinalAuthAPI] Force refreshing authentication...');
      const token = await SimpleJwtService.refreshToken();
      return !!token;
    } catch (error) {
      console.error('[FinalAuthAPI] Error refreshing authentication:', error);
      return false;
    }
  }

  /**
   * Debug method to test authentication system
   */
  static async debugAuth(): Promise<void> {
    console.log('\n=== 🔍 FinalAuthAPI Debug Info ===');
    
    try {
      // Check Redux state
      const { store } = require('../state/store');
      const state = store.getState();
      console.log('Redux Auth State:', {
        address: state.auth?.address?.substring(0, 8) + '...' || 'null',
        provider: state.auth?.provider || 'null',
        isLoggedIn: state.auth?.isLoggedIn || false,
      });

      // Check session info
      const sessionInfo = await SimpleJwtService.getSessionInfo();
      console.log('Session Info:', {
        hasToken: sessionInfo.hasToken,
        isValid: sessionInfo.isValid,
        expiresAt: sessionInfo.expiresAt?.toISOString(),
        deviceId: sessionInfo.deviceId?.substring(0, 20) + '...' || 'null',
      });

      // Try to get a token
      console.log('Attempting to get token...');
      const token = await SimpleJwtService.getToken();
      console.log('Token result:', token ? token.substring(0, 50) + '...' : 'null');
      
    } catch (error) {
      console.error('Debug error:', error);
    }
    
    console.log('=== End Debug Info ===\n');
  }

  /**
   * Manual logout - clear tokens
   */
  static async logout(): Promise<void> {
    await SimpleJwtService.clearToken();
    this.resetInstance();
  }
}

export { FinalAuthApiService };