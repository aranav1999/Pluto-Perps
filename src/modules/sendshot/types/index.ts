// src/modules/sendshot/types/index.ts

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
  cluster?: string; // 'mainnet' | 'devnet' | etc
  onStatusUpdate?: (status: string) => void;
}

export interface SendshotLaunchResponse {
  success: boolean;
  data?: {
    mintAddress: string;
    transactionId: string;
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
      claimedFee: {
        baseToken: number;
        quoteToken: number;
      };
      unclaimedFee: {
        baseToken: number;
        quoteToken: number;
      };
    };
  };
  error?: string;
}

export interface SendshotClaimFeeResponse {
  success: boolean;
  data?: {
    transaction: string; // base64-encoded transaction
  };
  error?: string;
}

export interface SendshotClaimKeypairResponse {
  success: boolean;
  error?: string;
}

// For navigation and screen props
export interface SendshotScreenProps {
  navigation: any;
  route: any;
}

// For component props
export interface SendshotLaunchSectionProps {
  containerStyle?: any;
  inputStyle?: any;
  buttonStyle?: any;
  launchButtonLabel?: string;
}

// Platform types
export type SendshotPlatform = 'pumpfun' | 'meteora';

// Token launch result
export interface TokenLaunchResult {
  success: boolean;
  mintAddress?: string;
  transactionId?: string;
  error?: string;
}

// Fee management types
export interface FeeInfo {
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

// Status callback type
export type StatusCallback = (status: string) => void;

// Analytics event types for Sendshot
export interface SendshotAnalyticsEvent {
  sendshot_launch_attempt: {
    token_name: string;
    token_symbol: string;
    description: string;
    has_twitter: boolean;
    has_telegram: boolean;
    has_website: boolean;
    has_image: boolean;
    initial_sol_amount: number;
    platform: string;
    wallet_provider: string;
    user_wallet: string;
  };
  sendshot_launch_success: {
    token_name: string;
    token_symbol: string;
    mint_address: string;
    transaction_id: string;
    duration_ms: number;
    platform: string;
    wallet_provider: string;
    user_wallet: string;
  };
  sendshot_launch_error: {
    token_name: string;
    token_symbol: string;
    error: string;
    duration_ms: number;
    platform: string;
    wallet_provider: string;
    user_wallet: string;
  };
  sendshot_claim_keypair_attempt: {
    mint_address: string;
    user_wallet: string;
  };
  sendshot_claim_keypair_success: {
    mint_address: string;
    user_wallet: string;
  };
  sendshot_claim_keypair_error: {
    mint_address: string;
    error: string;
    user_wallet: string;
  };
  sendshot_claim_fees_attempt: {
    token_mint: string;
    claimer: string;
    user_wallet: string;
  };
  sendshot_claim_fees_success: {
    token_mint: string;
    claimer: string;
    user_wallet: string;
  };
  sendshot_claim_fees_error: {
    token_mint: string;
    claimer: string;
    error: string;
    user_wallet: string;
  };
  sendshot_screen_opened: {
    user_wallet?: string;
    has_wallet: boolean;
  };
} 