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
            const token = await SimpleJwtService.getToken();
            if (token) {
              config.headers.Authorization = `Bearer ${token}`;
              console.log('[FinalAuthAPI] ✅ Added JWT token to request');
            } else {
              console.log('[FinalAuthAPI] ⚠️ No token available - request will be unauthenticated');
            }
          } catch (error) {
            console.log('[FinalAuthAPI] Error getting token:', error);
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
            console.log('[FinalAuthAPI] 401 error - clearing token and retrying...');
            
            originalRequest._retry = true;
            
            // Clear the cached token
            await SimpleJwtService.clearToken();
            
            // Try to get a fresh token
            const newToken = await SimpleJwtService.getToken();
            if (newToken && originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
              console.log('[FinalAuthAPI] ✅ Got fresh token - retrying request');
              return this.instance!.request(originalRequest);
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
   * Manual logout - clear tokens
   */
  static async logout(): Promise<void> {
    await SimpleJwtService.clearToken();
    this.resetInstance();
  }
}

export { FinalAuthApiService };