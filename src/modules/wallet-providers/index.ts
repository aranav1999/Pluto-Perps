// Components
export { default as EmbeddedWalletAuth } from './components/wallet/EmbeddedWallet';

// Hooks
export { useAuth } from './hooks/useAuth';
export { useWallet } from './hooks/useWallet';

// Services
export {
  default as initPrivyClient,
  default as getPrivyClient
} from './services/walletProviders/privy';

export {
  TransactionService,
  useTransactionService
} from './services/transaction/transactionService';

// Types
export type {
  // Wallet types
  StandardWallet,
  
  // Auth types
  WalletMonitorParams,

  TransactionFormat,
  SendTransactionOptions,
  
  // Provider types
  WalletProviderType,
  WalletProvidersConfig,
  PrivyClientConfig
} from './types';
