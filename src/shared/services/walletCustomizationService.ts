interface WalletCustomization {
  walletName: string;
  walletEmoji: string;
}

interface WalletCustomizationResponse {
  success: boolean;
  data: WalletCustomization;
  message?: string;
}

import { SERVER_URL } from '@env';

export const walletCustomizationService = {
  /**
   * Get wallet customization data for a specific wallet address
   */
  async getWalletCustomization(walletAddress: string): Promise<WalletCustomization> {
    try {
      console.log('Fetching wallet customization from:', `${SERVER_URL}/api/wallet/customization/${walletAddress}`);
      
      const response = await fetch(`${SERVER_URL}/api/wallet/customization/${walletAddress}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data: WalletCustomizationResponse = await response.json();
      
      if (data.success) {
        return data.data;
      } else {
        throw new Error(data.message || 'Failed to fetch wallet customization');
      }
    } catch (error) {
      console.error('Error fetching wallet customization:', error);
      // Return default values on error
      return {
        walletName: 'My Wallet',
        walletEmoji: '😀',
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
      console.log('Saving wallet customization to:', `${SERVER_URL}/api/wallet/customization`);
      console.log('Payload:', { walletAddress, walletName, walletEmoji });
      
      const response = await fetch(`${SERVER_URL}/api/wallet/customization`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          walletAddress,
          walletName,
          walletEmoji,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: WalletCustomizationResponse = await response.json();
      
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