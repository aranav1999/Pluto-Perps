// server/src/controllers/sendshotController.ts

import { Request, Response } from 'express';
import { SendshotService, SendshotLaunchParams } from '../services/sendshotService';
// Removed PinataSDK import - now using sendshot.ag API

export interface TokenLaunchRequest {
  userPublicKey: string;
  tokenName: string;
  tokenSymbol: string;
  description: string;
  imageUrl: string;
  amount?: number;
  twitter?: string;
  telegram?: string;
  website?: string;
  platform?: 'pumpfun' | 'meteora';
  cluster?: string; // e.g., 'mainnet', 'devnet'
}

export interface ClaimFeesRequest {
  tokenMint: string;
  claimer: string;
}

export interface PendingFeesRequest {
  tokenMint: string;
  claimer: string;
}

export interface ClaimKeypairRequest {
  mintAddress: string;
}

/**
 * Launch a new token using Sendshot API
 */
export async function launchTokenController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const {
      userPublicKey,
      tokenName,
      tokenSymbol,
      description,
      imageUrl,
      amount,
      twitter,
      telegram,
      website,
      platform,
      cluster,
    }: TokenLaunchRequest = req.body;

    console.log('[SendshotController] Token launch request:', {
      userPublicKey,
      tokenName,
      tokenSymbol,
      description,
      hasImageUri: !!imageUrl,
      amount,
      platform,
    });

    // Validate required fields
    if (!userPublicKey || !tokenName || !tokenSymbol || !description || !imageUrl) {
      res.status(400).json({
        success: false,
        error: 'Missing required fields: userPublicKey, tokenName, tokenSymbol, description, imageUrl',
      });
      return;
    }

    // Validate symbol length (Sendshot requirement)
    if (tokenSymbol.length >= 10) {
      res.status(400).json({
        success: false,
        error: 'Symbol must be less than 10 characters',
      });
      return;
    }

    // Prepare Sendshot launch parameters
    const sendshotParams: SendshotLaunchParams = {
      user: userPublicKey,
      name: tokenName,
      symbol: tokenSymbol,
      description: description,
      imageUrl: imageUrl,
      amount: amount,
      twitter: twitter,
      telegram: telegram,
      website: website,
      platform: platform || 'pumpfun',
      cluster,
    };

    // Launch token via Sendshot
    const result = await SendshotService.launchToken(sendshotParams);

    console.log('[SendshotController] Token launch successful:', result);

    res.status(200).json({
      success: true,
      data: {
        mintAddress: result.mintAddress,
        transactionId: result.transactionId,
      },
    });
  } catch (error: any) {
    console.error('[SendshotController] Token launch failed:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to launch token',
    });
  }
}

/**
 * Launch a new token using Sendshot API (Frontend signed)
 */
export async function launchTokenFrontendSignedController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const {
      userPublicKey,
      tokenName,
      tokenSymbol,
      description,
      imageUrl,
      amount,
      twitter,
      telegram,
      website,
      platform,
      cluster,
    }: TokenLaunchRequest = req.body;

    console.log('[SendshotController] Token launch (frontend signed) request:', {
      userPublicKey,
      tokenName,
      tokenSymbol,
      description,
      hasImageUri: !!imageUrl,
      amount,
      platform,
    });

    // Validate required fields
    if (!userPublicKey || !tokenName || !tokenSymbol || !description || !imageUrl) {
      res.status(400).json({
        success: false,
        error: 'Missing required fields: userPublicKey, tokenName, tokenSymbol, description, imageUrl',
      });
      return;
    }

    // Validate symbol length
    if (tokenSymbol.length >= 10) {
      res.status(400).json({
        success: false,
        error: 'Symbol must be less than 10 characters',
      });
      return;
    }

    // Prepare Sendshot launch parameters
    const sendshotParams: SendshotLaunchParams = {
      user: userPublicKey,
      name: tokenName,
      symbol: tokenSymbol,
      description: description,
      imageUrl: imageUrl,
      amount: amount,
      twitter: twitter,
      telegram: telegram,
      website: website,
      platform: platform || 'pumpfun',
      cluster,
    };

    // Launch token via Sendshot (frontend signed)
    const result = await SendshotService.launchTokenFrontendSigned(sendshotParams);

    console.log('[SendshotController] Token launch (frontend signed) successful:', result);

    res.status(200).json({
      success: true,
      data: {
        mintAddress: result.mintAddress,
        transactionId: result.transactionId,
      },
    });
  } catch (error: any) {
    console.error('[SendshotController] Token launch (frontend signed) failed:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to launch token',
    });
  }
}

/**
 * Claim mint keypair for a previously minted token
 */
export async function claimKeypairController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const { mintAddress }: ClaimKeypairRequest = req.body;

    console.log('[SendshotController] Claim keypair request:', { mintAddress });

    if (!mintAddress) {
      res.status(400).json({
        success: false,
        error: 'Missing required field: mintAddress',
      });
      return;
    }

    await SendshotService.claimMintKeypair({ mintAddress });

    console.log('[SendshotController] Keypair claimed successfully');

    res.status(200).json({
      success: true,
      message: 'Keypair claimed successfully',
    });
  } catch (error: any) {
    console.error('[SendshotController] Claim keypair failed:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to claim keypair',
    });
  }
}

/**
 * Get pending creator and LP fees for a token
 */
export async function getPendingFeesController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const { tokenMint, claimer }: PendingFeesRequest = req.body;

    console.log('[SendshotController] Get pending fees request:', { tokenMint, claimer });

    if (!tokenMint || !claimer) {
      res.status(400).json({
        success: false,
        error: 'Missing required fields: tokenMint, claimer',
      });
      return;
    }

    const result = await SendshotService.getPendingFee({ tokenMint, claimer });

    console.log('[SendshotController] Pending fees retrieved successfully');

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    console.error('[SendshotController] Get pending fees failed:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get pending fees',
    });
  }
}

/**
 * Claim creator fees for a token
 */
export async function claimCreatorFeesController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const { tokenMint, claimer }: ClaimFeesRequest = req.body;

    console.log('[SendshotController] Claim creator fees request:', { tokenMint, claimer });

    if (!tokenMint || !claimer) {
      res.status(400).json({
        success: false,
        error: 'Missing required fields: tokenMint, claimer',
      });
      return;
    }

    const result = await SendshotService.claimCreatorFee({ tokenMint, claimer });

    console.log('[SendshotController] Creator fees claimed successfully');

    res.status(200).json({
      success: true,
      data: {
        transaction: result.tx,
      },
    });
  } catch (error: any) {
    console.error('[SendshotController] Claim creator fees failed:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to claim creator fees',
    });
  }
} 

export async function getPresignedPinataUrlController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    // Use sendshot.ag API to get presigned URL
    console.log("Sendshot API key:", process.env.SENDSHOT_API_KEY);
    const response = await fetch('https://api.sendshot.ag/image/get-signed-url', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.SENDSHOT_API_KEY || 'FF5AFEBE-C665-4EC4-B78F-CDA2D1ADC70F',
      },
    });
    console.log("response:", response);
    
    

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    

    if (!data.url) {
      throw new Error('No URL received from sendshot.ag API');
    }

      res.status(200).json({
        success: true,
        data: {
          url: data.url
        },
      });
    } catch (error: any) {
    console.error('[SendshotController] Get presigned URL failed:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get presigned URL',
    });
  }
}