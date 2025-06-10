// File: src/config/index.ts

import {
  PRIVY_APP_ID,
  PRIVY_CLIENT_ID,
} from '@env';

/** Extended config for each auth provider */
export interface PrivyConfig {
  appId: string;
  clientId: string;
  logo?: string;
}

export interface DynamicConfig {
  environmentId: string;
  appName: string;
  appLogoUrl: string;
}

export interface TurnkeyConfig {
  baseUrl: string;
  rpId: string;
  rpName: string;
  organizationId: string;
}

/** The shape of our custom AuthProviderConfig */
export interface AuthProviderConfig {
  provider: 'privy';
  loginMethods: Array<'email' | 'sms' | 'google' | 'apple'>;
  privy: PrivyConfig;
}

/** Transaction config (unchanged) */
export interface TransactionProviderConfig {
  defaultFeeTier: string;
  defaultMode: 'priority' | 'jito';
  feeTiers: {
    low: number;
    medium: number;
    high: number;
    'very-high': number;
  };
  network: 'mainnet-beta' | 'devnet' | 'testnet';
}

/** Provide default auth config, reading from env or fallback. */
export const DefaultAuthConfig: AuthProviderConfig = {
  provider: 'privy', // or 'dynamic', 'turnkey', etc.
  loginMethods: ['email', 'google', 'apple'],

  privy: {
    appId: PRIVY_APP_ID || '',
    clientId: PRIVY_CLIENT_ID || '',
    logo: '@assets/images/appLogo.png', // Add your logo URL here
  },
};

/** Provide default transaction config. */
export const DefaultTransactionConfig: TransactionProviderConfig = {
  defaultMode: 'priority',
  feeTiers: {
    low: 100000,
    medium: 5000000,
    high: 100000000,
    'very-high': 2000000000,
  },
  network: 'mainnet-beta',
  defaultFeeTier: ''
};

/** Overall customization config shape. */
export interface CustomizationConfig {
  auth: AuthProviderConfig;
  transaction: TransactionProviderConfig;
}

/** The combined default config. */
export const DefaultCustomizationConfig: CustomizationConfig = {
  auth: DefaultAuthConfig,
  transaction: DefaultTransactionConfig,
};
