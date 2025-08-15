// src/modules/sendshot/services/sendshotService.ts

import { SENDSHOT_API_KEY } from '@env';

const SENDSHOT_API_BASE_URL = 'https://sendhsot-minter-peand.ondigitalocean.app';

export interface SendshotLaunchParams {
  userPublicKey: string;
  tokenName: string;
  tokenSymbol: string;
  description: string;
  imageUri: string;
  amount?: number;
  twitter?: string;
  telegram?: string;
  website?: string;
  platform?: 'pumpfun' | 'meteora';
  cluster?: string; // e.g., 'mainnet', 'devnet'
  onStatusUpdate?: (status: string) => void;
}

export interface SendshotLaunchResponse {
  success: boolean;
  needsSigning?: boolean;
  data?: {
    mintAddress: string;
    transactionId?: string;
    unsignedTransaction?: string;
  };
  error?: string;
}

export interface SendshotFeeParams {
  tokenMint: string;
  claimer: string;
}

export interface SendshotPendingFeeResponse {
  success: boolean;
  data?: {
    isMigrated: boolean;
    curve: {
      baseToken: number;
      quoteToken: number;
    };
    lp: {
      baseToken: number;
      quoteToken: number;
    };
  };
  error?: string;
}

export interface SendshotClaimFeeResponse {
  success: boolean;
  data?: {
    transaction: string;
  };
  error?: string;
}

export interface SendshotClaimKeypairResponse {
  success: boolean;
  error?: string;
}

/**
 * Launch a new token using Sendshot API
 */
export async function launchTokenViaSendshot(
  params: SendshotLaunchParams
): Promise<SendshotLaunchResponse> {
  const {
    userPublicKey,
    tokenName,
    tokenSymbol,
    description,
    imageUri,
    amount,
    twitter,
    telegram,
    website,
    platform,
    cluster,
    onStatusUpdate,
  } = params;

  try {
    console.log('[SendshotService] Launching token via Sendshot:', {
      userPublicKey,
      tokenName,
      tokenSymbol,
      description,
      hasImageUri: !!imageUri,
      amount,
      platform,
    });

    onStatusUpdate?.('Preparing token launch with Sendshot...');

    // Prepare request payload
    const payload = {
      user: userPublicKey,
      name: tokenName,
      symbol: tokenSymbol,
      description,
      imageUrl: imageUri,
      amount,
      twitter: twitter || '',
      telegram: telegram || '',
      website: website || '',
      platform: platform || 'pumpfun',
      referral: 'pluto',
      cluster,
    };

    onStatusUpdate?.('Launching token...');

    const response = await fetch(`${SENDSHOT_API_BASE_URL}/mint/post-signed-tx`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': SENDSHOT_API_KEY,
      },
      body: JSON.stringify(payload),
    });

    const result = await response.json();

    console.log('[SendshotService] Raw API response:', {
      status: response.status,
      ok: response.ok,
      result: result
    });

    if (!response.ok) {
      throw new Error(result.error || result.message || `HTTP error! status: ${response.status}`);
    }

    // Check if we got an unsigned transaction that needs to be signed
    // The API returns {mint: "...", tx: "base64_transaction"} where tx is the unsigned transaction
    console.log('[SendshotService] Checking for unsigned transaction. tx exists:', !!result.tx, 'tx length:', result.tx?.length);
    
    if (result.tx && result.tx.length > 100) {
      console.log('[SendshotService] Got unsigned transaction, need to sign and submit');
      onStatusUpdate?.('Transaction ready for signing...');
      
      // Return the unsigned transaction for the hook to handle signing
      return {
        success: true,
        needsSigning: true,
        data: {
          mintAddress: result.mint || result.mintAddress || result.mint_address,
          unsignedTransaction: result.tx,
        },
      };
    }

    console.log('[SendshotService] Token launch successful:', result);
    onStatusUpdate?.('Token launched successfully!');

    return {
      success: true,
      data: {
        mintAddress: result.mintAddress || result.mint || result.mint_address,
        transactionId: result.transactionId || result.transaction || result.tx || result.signature,
      },
    };
  } catch (error: any) {
    console.error('[SendshotService] Token launch failed:', error);
    onStatusUpdate?.(`Launch failed: ${error.message}`);
    
    return {
      success: false,
      error: error.message || 'Unknown error occurred',
    };
  }
}

/**
 * Launch a new token using Sendshot API (Frontend signed)
 */
export async function launchTokenViaSendshotFrontendSigned(
  params: SendshotLaunchParams
): Promise<SendshotLaunchResponse> {
  const {
    userPublicKey,
    tokenName,
    tokenSymbol,
    description,
    imageUri,
    amount,
    twitter,
    telegram,
    website,
    platform,
    cluster,
    onStatusUpdate,
  } = params;

  try {
    console.log('[SendshotService] Launching token via Sendshot (frontend signed):', {
      userPublicKey,
      tokenName,
      tokenSymbol,
      description,
      hasImageUri: !!imageUri,
      amount,
      platform,
    });

    onStatusUpdate?.('Preparing token launch with Sendshot (frontend signed)...');

    // Prepare request payload
    const payload = {
      user: userPublicKey,
      name: tokenName,
      symbol: tokenSymbol,
      description,
      imageUrl: imageUri,
      amount,
      twitter: twitter || '',
      telegram: telegram || '',
      website: website || '',
      platform: platform || 'pumpfun',
      referral: 'pluto',
      cluster,
    };

    onStatusUpdate?.('Launching token...');

    const response = await fetch(`${SENDSHOT_API_BASE_URL}/mint/post-signed-tx`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': SENDSHOT_API_KEY,
      },
      body: JSON.stringify(payload),
    });

    const result = await response.json();

    console.log('[SendshotService] Raw API response (frontend signed):', {
      status: response.status,
      ok: response.ok,
      result: result
    });

    if (!response.ok) {
      throw new Error(result.error || result.message || `HTTP error! status: ${response.status}`);
    }

    // Check if we got an unsigned transaction that needs to be signed
    console.log('[SendshotService] (Frontend signed) Checking for unsigned transaction. tx exists:', !!result.tx, 'tx length:', result.tx?.length);
    
    if (result.tx && result.tx.length > 100) {
      console.log('[SendshotService] Got unsigned transaction (frontend signed), need to sign and submit');
      onStatusUpdate?.('Transaction ready for signing...');
      
      return {
        success: true,
        needsSigning: true,
        data: {
          mintAddress: result.mint || result.mintAddress || result.mint_address,
          unsignedTransaction: result.tx,
        },
      };
    }

    console.log('[SendshotService] Token launch (frontend signed) successful:', result);
    onStatusUpdate?.('Token launched successfully!');

    return {
      success: true,
      data: {
        mintAddress: result.mintAddress || result.mint || result.mint_address,
        transactionId: result.hash,
      },
    };
  } catch (error: any) {
    console.error('[SendshotService] Token launch (frontend signed) failed:', error);
    onStatusUpdate?.(`Launch failed: ${error.message}`);
    
    return {
      success: false,
      error: error.message || 'Unknown error occurred',
    };
  }
}

/**
 * Submit a signed transaction to Sendshot API
 */
export async function submitSignedTransaction(
  signedTransaction: string,
  mintAddress: string,
): Promise<SendshotLaunchResponse> {
  try {
    console.log('[SendshotService] Submitting signed transaction:', { mintAddress });

    // Include original token parameters as required by the API
    const payload = {
      mintAddress: mintAddress,
      tx: signedTransaction,
    };

    const response = await fetch(`${SENDSHOT_API_BASE_URL}/mint/sign-tx`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': SENDSHOT_API_KEY,
      },
      body: JSON.stringify(payload),
    });

    const result = await response.json();

    console.log('[SendshotService] Submit signed transaction response:', {
      status: response.status,
      ok: response.ok,
      result: result
    });

    if (!response.ok) {
      throw new Error(result.error || result.message || `HTTP error! status: ${response.status}`);
    }

    console.log('[SendshotService] Signed transaction submitted successfully:', result);

    return {
      success: true,
      data: {
        mintAddress: mintAddress,
        transactionId: result.hash,
      },
    };
  } catch (error: any) {
    console.error('[SendshotService] Submit signed transaction failed:', error);
    
    return {
      success: false,
      error: error.message || 'Unknown error occurred',
    };
  }
}

/**
 * Claim mint keypair for a previously minted token
 */
export async function claimMintKeypair(mintAddress: string): Promise<SendshotClaimKeypairResponse> {
  try {
    console.log('[SendshotService] Claiming mint keypair:', mintAddress);

    const response = await fetch(`${SENDSHOT_API_BASE_URL}/mint/claim`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': SENDSHOT_API_KEY,
      },
      body: JSON.stringify({
        mintAddress: mintAddress,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || `HTTP error! status: ${response.status}`);
    }

    console.log('[SendshotService] Mint keypair claimed successfully');
    return { success: true };
  } catch (error: any) {
    console.error('[SendshotService] Claim mint keypair failed:', error);
    return {
      success: false,
      error: error.message || 'Unknown error occurred',
    };
  }
}

/**
 * Get pending fees for a token
 */
export async function getPendingFees(params: SendshotFeeParams): Promise<SendshotPendingFeeResponse> {
  try {
    console.log('[SendshotService] Getting pending fees:', params);

    const response = await fetch(`${SENDSHOT_API_BASE_URL}/fee/pending-fee`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': SENDSHOT_API_KEY,
      },
      body: JSON.stringify({
        tokenMint: params.tokenMint,
        claimer: params.claimer,
      }),
    });

    const result = await response.json();
    console.log('[SendshotService] Raw pending-fee response:', result);

    if (!response.ok) {
      throw new Error(result.error || `HTTP error! status: ${response.status}`);
    }

    console.log('[SendshotService] Pending fees retrieved successfully:', result);
    return {
      success: true,
      data: result,
    };
  } catch (error: any) {
    console.error('[SendshotService] Get pending fees failed:', error);
    return {
      success: false,
      error: error.message || 'Unknown error occurred',
    };
  }
}

/**
 * Claim creator fees for a token
 */
export async function claimCreatorFees(params: SendshotFeeParams): Promise<SendshotClaimFeeResponse> {
  try {
    console.log('[SendshotService] Claiming creator fees:', params);

    const response = await fetch(`${SENDSHOT_API_BASE_URL}/fee/claim-creator-fee`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': SENDSHOT_API_KEY,
      },
      body: JSON.stringify({
        tokenMint: params.tokenMint,
        claimer: params.claimer,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || `HTTP error! status: ${response.status}`);
    }

    console.log('[SendshotService] Creator fees claimed successfully:', result);
    return {
      success: true,
      data: {
        // Support both possible keys from API
        transaction: result.transaction || result.tx,
      },
    };
  } catch (error: any) {
    console.error('[SendshotService] Claim creator fees failed:', error);
    return {
      success: false,
      error: error.message || 'Unknown error occurred',
    };
  }
} 