// server/src/services/sendshotService.ts

import axios, { AxiosResponse } from 'axios';

// Sendshot API Configuration
const SENDSHOT_API_BASE_URL = process.env.SENDSHOT_API_BASE_URL || 'https://sendhsot-minter-peand.ondigitalocean.app';
const SENDSHOT_API_KEY = process.env.SENDSHOT_API_KEY || 'FF5AFEBE-C665-4EC4-B78F-CDA2D1ADC70F';

export interface SendshotLaunchParams {
  user: string;
  name: string;
  symbol: string;
  description: string;
  imageUrl: string;
  amount?: number;
  twitter?: string;
  telegram?: string;
  website?: string;
  platform?: 'pumpfun' | 'meteora';
  cluster?: string; // e.g., 'mainnet', 'devnet' (optional)
}

export interface SendshotLaunchResponse {
  mintAddress: string;
  transactionId: string;
}

export interface SendshotClaimParams {
  mintAddress: string;
}

export interface SendshotSignTxParams {
  mintAddress: string;
  tx: string;
}

export interface SendshotSignTxResponse {
  hash: string;
}

export interface SendshotFeeParams {
  tokenMint: string;
  claimer: string;
}

export interface SendshotPendingFeeResponse {
  isMigrated: boolean;
  curve: {
    baseToken: number;
    quoteToken: number;
  };
  lp: {
    claimedFee: {
      baseToken: number;
      quoteToken: number;
    };
    unclaimedFee: {
      baseToken: number;
      quoteToken: number;
    };
  };
}

export interface SendshotClaimFeeResponse {
  tx: string; // base64-encoded transaction
}

export interface SendshotBlockTokenParams {
  tokenMint: string;
}

export interface SendshotBlockTokenResponse {
  blocked: boolean;
}

export class SendshotService {
  private static baseUrl = SENDSHOT_API_BASE_URL;
  
  /**
   * Get headers with API key for Sendshot requests
   */
  private static getHeaders() {
    if (!SENDSHOT_API_KEY) {
      throw new Error('SENDSHOT_API_KEY environment variable is required');
    }
    
    return {
      'Content-Type': 'application/json',
      'X-API-Key': SENDSHOT_API_KEY,
    };
  }

  /**
   * Launch a new token using Sendshot API (Backend signed)
   */
  static async launchToken(params: SendshotLaunchParams): Promise<SendshotLaunchResponse> {
    try {
      console.log('[SendshotService] Launching token:', params);
      
      const response: AxiosResponse<SendshotLaunchResponse> = await axios.post(
        `${this.baseUrl}/mint/launch`,
        {
          user: params.user,
          name: params.name,
          symbol: params.symbol,
          description: params.description,
          imageUrl: params.imageUrl,
          amount: params.amount,
          twitter: params.twitter || '',
          telegram: params.telegram || '',
          website: params.website || '',
          platform: params.platform || 'pumpfun',
          referral: 'pluto',
          cluster: params.cluster,
        },
        {
          headers: this.getHeaders(),
          timeout: 30000, // 30 second timeout
        }
      );

      console.log('[SendshotService] Token launch successful:', response.data);
      return response.data;
    } catch (error: any) {
      console.error('[SendshotService] Token launch failed:', error);
      
      if (error.response) {
        // Server responded with error status
        console.error('[SendshotService] Response status:', error.response.status);
        console.error('[SendshotService] Response headers:', error.response.headers);
        console.error('[SendshotService] Response data:', error.response.data);
        
        // If response data is HTML (starts with <), log it for debugging
        if (typeof error.response.data === 'string' && error.response.data.startsWith('<')) {
          console.error('[SendshotService] Received HTML instead of JSON. First 200 chars:', error.response.data.substring(0, 200));
        }
        
        throw new Error(`Sendshot API Error (${error.response.status}): ${error.response.data?.error || error.response.statusText}`);
      } else if (error.request) {
        // Request was made but no response received
        console.error('[SendshotService] No response received. Request config:', error.config);
        throw new Error('Sendshot API: No response received');
      } else {
        // Something else happened
        throw new Error(`Sendshot API: ${error.message}`);
      }
    }
  }

  /**
   * Launch a new token using Sendshot API (Frontend signed)
   */
  static async launchTokenFrontendSigned(params: SendshotLaunchParams): Promise<SendshotLaunchResponse> {
    try {
      console.log('[SendshotService] Launching token (frontend signed):', params);
      
      const response: AxiosResponse<SendshotLaunchResponse> = await axios.post(
        `${this.baseUrl}/mint/post-signed-tx`,
        {
          user: params.user,
          name: params.name,
          symbol: params.symbol,
          description: params.description,
          imageUrl: params.imageUrl,
          amount: params.amount,
          twitter: params.twitter || '',
          telegram: params.telegram || '',
          website: params.website || '',
          platform: params.platform || 'pumpfun',
          referral: 'pluto',
          cluster: params.cluster,
        },
        {
          headers: this.getHeaders(),
          timeout: 30000,
        }
      );

      console.log('[SendshotService] Token launch (frontend signed) successful:', response.data);
      return response.data;
    } catch (error: any) {
      console.error('[SendshotService] Token launch (frontend signed) failed:', error);
      
      if (error.response) {
        console.error('[SendshotService] Response status:', error.response.status);
        console.error('[SendshotService] Response headers:', error.response.headers);
        console.error('[SendshotService] Response data:', error.response.data);
        
        if (typeof error.response.data === 'string' && error.response.data.startsWith('<')) {
          console.error('[SendshotService] Received HTML instead of JSON. First 200 chars:', error.response.data.substring(0, 200));
        }
        
        throw new Error(`Sendshot API Error (${error.response.status}): ${error.response.data?.error || error.response.statusText}`);
      } else if (error.request) {
        console.error('[SendshotService] No response received. Request config:', error.config);
        throw new Error('Sendshot API: No response received');
      } else {
        throw new Error(`Sendshot API: ${error.message}`);
      }
    }
  }

  /**
   * Claim mint keypair for a previously minted token
   */
  static async claimMintKeypair(params: SendshotClaimParams): Promise<void> {
    try {
      console.log('[SendshotService] Claiming mint keypair:', params);
      
      await axios.post(
        `${this.baseUrl}/mint/claim`,
        {
          mintAddress: params.mintAddress,
        },
        {
          headers: this.getHeaders(),
          timeout: 30000,
        }
      );

      console.log('[SendshotService] Mint keypair claimed successfully');
    } catch (error: any) {
      console.error('[SendshotService] Claim mint keypair failed:', error);
      
      if (error.response) {
        throw new Error(`Sendshot API Error: ${error.response.data?.error || error.response.statusText}`);
      } else if (error.request) {
        throw new Error('Sendshot API: No response received');
      } else {
        throw new Error(`Sendshot API: ${error.message}`);
      }
    }
  }

  /**
   * Sign transaction for a given mint address
   */
  static async signTransaction(params: SendshotSignTxParams): Promise<SendshotSignTxResponse> {
    try {
      console.log('[SendshotService] Signing transaction:', params);
      
      const response: AxiosResponse<SendshotSignTxResponse> = await axios.post(
        `${this.baseUrl}/mint/sign-tx`,
        {
          mintAddress: params.mintAddress,
          tx: params.tx,
        },
        {
          headers: this.getHeaders(),
          timeout: 30000,
        }
      );

      console.log('[SendshotService] Transaction signed successfully:', response.data);
      return response.data;
    } catch (error: any) {
      console.error('[SendshotService] Sign transaction failed:', error);
      
      if (error.response) {
        throw new Error(`Sendshot API Error: ${error.response.data?.error || error.response.statusText}`);
      } else if (error.request) {
        throw new Error('Sendshot API: No response received');
      } else {
        throw new Error(`Sendshot API: ${error.message}`);
      }
    }
  }

  /**
   * Get pending creator and LP fees for a token
   */
  static async getPendingFee(params: SendshotFeeParams): Promise<SendshotPendingFeeResponse> {
    try {
      console.log('[SendshotService] Getting pending fee:', params);
      
      const response: AxiosResponse<SendshotPendingFeeResponse> = await axios.post(
        `${this.baseUrl}/fee/pending-fee`,
        {
          tokenMint: params.tokenMint,
          claimer: params.claimer,
        },
        {
          headers: this.getHeaders(),
          timeout: 30000,
        }
      );

      console.log('[SendshotService] Pending fee retrieved successfully:', response.data);
      return response.data;
    } catch (error: any) {
      console.error('[SendshotService] Get pending fee failed:', error);
      
      if (error.response) {
        throw new Error(`Sendshot API Error: ${error.response.data?.error || error.response.statusText}`);
      } else if (error.request) {
        throw new Error('Sendshot API: No response received');
      } else {
        throw new Error(`Sendshot API: ${error.message}`);
      }
    }
  }

  /**
   * Claim creator fees for a token
   */
  static async claimCreatorFee(params: SendshotFeeParams): Promise<SendshotClaimFeeResponse> {
    try {
      console.log('[SendshotService] Claiming creator fee:', params);
      
      const response: AxiosResponse<SendshotClaimFeeResponse> = await axios.post(
        `${this.baseUrl}/fee/claim-creator-fee`,
        {
          tokenMint: params.tokenMint,
          claimer: params.claimer,
        },
        {
          headers: this.getHeaders(),
          timeout: 30000,
        }
      );

      console.log('[SendshotService] Creator fee claimed successfully:', response.data);
      return response.data;
    } catch (error: any) {
      console.error('[SendshotService] Claim creator fee failed:', error);
      
      if (error.response) {
        throw new Error(`Sendshot API Error: ${error.response.data?.error || error.response.statusText}`);
      } else if (error.request) {
        throw new Error('Sendshot API: No response received');
      } else {
        throw new Error(`Sendshot API: ${error.message}`);
      }
    }
  }

  /**
   * Block a token by its mint address
   */
  static async blockToken(params: SendshotBlockTokenParams): Promise<SendshotBlockTokenResponse> {
    try {
      console.log('[SendshotService] Blocking token:', params);
      
      const response: AxiosResponse<SendshotBlockTokenResponse> = await axios.post(
        `${this.baseUrl}/partner/block`,
        {
          tokenMint: params.tokenMint,
        },
        {
          headers: this.getHeaders(),
          timeout: 30000,
        }
      );

      console.log('[SendshotService] Token blocked successfully:', response.data);
      return response.data;
    } catch (error: any) {
      console.error('[SendshotService] Block token failed:', error);
      
      if (error.response) {
        throw new Error(`Sendshot API Error: ${error.response.data?.error || error.response.statusText}`);
      } else if (error.request) {
        throw new Error('Sendshot API: No response received');
      } else {
        throw new Error(`Sendshot API: ${error.message}`);
      }
    }
  }
} 