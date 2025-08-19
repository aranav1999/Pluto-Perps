/**
 * Provider-specific type definitions for the embeddedWalletProviders module
 */

/**
 * Supported wallet provider types
 */
export type WalletProviderType = 'privy' | 'mwa';

/**
 * Privy client configuration
 */
export interface PrivyClientConfig {
  appId: string;
  clientId: string;
}

/**
 * Unified wallet provider configuration
 */
export interface WalletProvidersConfig {
  provider: WalletProviderType;
  privy?: PrivyClientConfig;
} 