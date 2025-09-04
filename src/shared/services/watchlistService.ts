import { WatchlistAPIResponse } from '../state/watchlist/types';
import { FinalAuthApiService } from './finalAuthApiService';

export class WatchlistService {
  private static instance: WatchlistService;

  private constructor() {}

  public static getInstance(): WatchlistService {
    if (!WatchlistService.instance) {
      WatchlistService.instance = new WatchlistService();
    }
    return WatchlistService.instance;
  }

  /**
   * Get user's complete watchlist
   */
  async getUserWatchlist(userId: string): Promise<WatchlistAPIResponse> {
    try {
      console.log(`[WatchlistService] Fetching watchlist for user: ${userId.substring(0, 8)}...`);
      
      const response = await FinalAuthApiService.get(`/api/watchlist/${userId}`);
      const data = response.data;

      console.log(`[WatchlistService] Successfully fetched watchlist. Count: ${data.watchlist?.length || 0}`);
      return data;
    } catch (error: any) {
      console.error('[WatchlistService] Error fetching watchlist:', error);
      return {
        success: false,
        error: error.message || 'Network error while fetching watchlist',
      };
    }
  }

  /**
   * Add token to watchlist
   */
  async addToWatchlist(userId: string, tokenAddress: string): Promise<WatchlistAPIResponse> {
    try {
      console.log(`[WatchlistService] Adding token ${tokenAddress.substring(0, 8)}... to watchlist for user: ${userId.substring(0, 8)}...`);
      
      const response = await FinalAuthApiService.post('/api/watchlist/add', {
        userId,
        tokenAddress,
      });
      const data = response.data;

      console.log(`[WatchlistService] Successfully added token to watchlist`);
      return data;
    } catch (error: any) {
      console.error('[WatchlistService] Error adding to watchlist:', error);
      return {
        success: false,
        error: error.message || 'Network error while adding to watchlist',
      };
    }
  }

  /**
   * Remove token from watchlist
   */
  async removeFromWatchlist(userId: string, tokenAddress: string): Promise<WatchlistAPIResponse> {
    try {
      console.log(`[WatchlistService] Removing token ${tokenAddress.substring(0, 8)}... from watchlist for user: ${userId.substring(0, 8)}...`);
      
      const response = await FinalAuthApiService.delete('/api/watchlist/remove', {
        data: {
          userId,
          tokenAddress,
        },
      });
      const data = response.data;

      console.log(`[WatchlistService] Successfully removed token from watchlist`);
      return data;
    } catch (error: any) {
      console.error('[WatchlistService] Error removing from watchlist:', error);
      return {
        success: false,
        error: error.message || 'Network error while removing from watchlist',
      };
    }
  }

  /**
   * Check if token is in user's watchlist
   */
  async checkTokenInWatchlist(userId: string, tokenAddress: string): Promise<WatchlistAPIResponse & { isWatchlisted?: boolean }> {
    try {
      console.log(`[WatchlistService] Checking if token ${tokenAddress.substring(0, 8)}... is watchlisted for user: ${userId.substring(0, 8)}...`);
      
      const response = await FinalAuthApiService.get(`/api/watchlist/check/${userId}/${tokenAddress}`);
      const data = response.data;

      return data;
    } catch (error: any) {
      console.error('[WatchlistService] Error checking watchlist status:', error);
      return {
        success: false,
        error: error.message || 'Network error while checking watchlist status',
      };
    }
  }

  /**
   * Toggle token in watchlist (add if not present, remove if present)
   */
  async toggleWatchlist(userId: string, tokenAddress: string, isCurrentlyWatchlisted: boolean): Promise<WatchlistAPIResponse> {
    if (isCurrentlyWatchlisted) {
      return this.removeFromWatchlist(userId, tokenAddress);
    } else {
      return this.addToWatchlist(userId, tokenAddress);
    }
  }
}

// Export singleton instance
export const watchlistService = WatchlistService.getInstance();