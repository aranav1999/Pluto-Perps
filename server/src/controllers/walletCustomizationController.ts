import { Request, Response } from 'express';
import { UserModel } from '../db/models/user';
import supabase from '../db/supabase';

const userModel = new UserModel(supabase);

interface WalletCustomizationRequest {
  walletAddress: string;
  walletName: string;
  walletEmoji: string;
}

/**
 * Get wallet customization data for a specific wallet address
 */
export const getWalletCustomization = async (req: Request, res: Response) => {
  try {
    const { walletAddress } = req.params;

    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        message: 'Wallet address is required',
      });
    }

    console.log('Looking for wallet customization for address:', walletAddress);

    // Find user by wallet address (using id field as wallet address)
    const user = await userModel.findById(walletAddress);

    if (!user) {
      // Return default values if user not found
      console.log('User not found, returning default values');
      return res.json({
        success: true,
        data: {
          walletName: 'My Wallet',
          walletEmoji: '😀',
        },
      });
    }

    console.log('Found user:', { id: user.id, wallet_name: user.wallet_name, wallet_emoji: user.wallet_emoji });

    return res.json({
      success: true,
      data: {
        walletName: user.wallet_name || 'My Wallet',
        walletEmoji: user.wallet_emoji || '😀',
      },
    });
  } catch (error) {
    console.error('Error fetching wallet customization:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

/**
 * Save wallet customization data
 */
export const saveWalletCustomization = async (req: Request, res: Response) => {
  try {
    const { walletAddress, walletName, walletEmoji }: WalletCustomizationRequest = req.body;

    // Validation
    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        message: 'Wallet address is required',
      });
    }

    if (!walletName || walletName.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Wallet name is required',
      });
    }

    if (walletName.trim().length > 20) {
      return res.status(400).json({
        success: false,
        message: 'Wallet name must be 20 characters or less',
      });
    }

    if (!walletEmoji) {
      return res.status(400).json({
        success: false,
        message: 'Wallet emoji is required',
      });
    }

    // Check if user exists
    let user = await userModel.findById(walletAddress);

    if (user) {
      // Update existing user
      const updatedUser = await userModel.updateUser(walletAddress, {
        wallet_name: walletName.trim(),
        wallet_emoji: walletEmoji,
      });

      return res.json({
        success: true,
        message: 'Wallet customization updated successfully',
        data: {
          walletName: updatedUser.wallet_name,
          walletEmoji: updatedUser.wallet_emoji,
        },
      });
    } else {
      // Create new user with wallet customization
      const newUser = await userModel.createUser({
        id: walletAddress,
        username: `user_${walletAddress.slice(0, 8)}`,
        provider: 'wallet',
        wallet_name: walletName.trim(),
        wallet_emoji: walletEmoji,
      });

      return res.json({
        success: true,
        message: 'Wallet customization saved successfully',
        data: {
          walletName: newUser.wallet_name,
          walletEmoji: newUser.wallet_emoji,
        },
      });
    }
  } catch (error) {
    console.error('Error saving wallet customization:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
}; 