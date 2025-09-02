interface WalletCustomization {
  walletName: string;
  walletEmoji: string;
}

interface WalletCustomizationResponse {
  success: boolean;
  data: WalletCustomization;
  message?: string;
}

import { FinalAuthApiService } from './finalAuthApiService';

export const walletCustomizationService = {
  /**
   * Get wallet customization data for a specific wallet address
   */
  async getWalletCustomization(walletAddress: string): Promise<WalletCustomization> {
    try {
      console.log('Fetching wallet customization for:', walletAddress.substring(0, 8) + '...');
      
      const response = await FinalAuthApiService.get(`/api/wallet/customization/${walletAddress}`);
      const data: WalletCustomizationResponse = response.data;
      
      if (data.success) {
        return data.data;
      } else {
        throw new Error(data.message || 'Failed to fetch wallet customization');
      }
    } catch (error) {
      console.error('Error fetching wallet customization:', error);
      // Return default values on error, let hook handle emoji assignment
      return {
        walletName: 'My Wallet',
        walletEmoji: '',
      };
    }
  },

  /**
   * Save wallet customization data
   */
  async saveWalletCustomization(
    walletAddress: string,
    walletName: string,
    walletEmoji: string
  ): Promise<WalletCustomization> {
    try {
      console.log('Saving wallet customization for:', walletAddress.substring(0, 8) + '...');
      console.log('Payload:', { walletAddress, walletName, walletEmoji });
      
      const response = await FinalAuthApiService.post('/api/wallet/customization', {
        walletAddress,
        walletName,
        walletEmoji,
      });

      const data: WalletCustomizationResponse = response.data;
      
      if (data.success) {
        return data.data;
      } else {
        throw new Error(data.message || 'Failed to save wallet customization');
      }
    } catch (error) {
      console.error('Error saving wallet customization:', error);
      throw error;
    }
  },
}; 