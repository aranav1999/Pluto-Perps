# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Mobile App Commands
- `pnpm start` - Start Expo development server in standard mode
- `pnpm dev` - Start in development mode with enhanced debugging tools
- `pnpm ios` - Run on iOS simulator
- `pnpm android` - Run on Android emulator
- `pnpm lint` - Run ESLint for code quality checks

### Server Commands (from `/server` directory)
- `pnpm dev` - Start server in development mode with auto-reload
- `pnpm build` - Build server for production
- `pnpm start` - Start production server

## Project Architecture

### High-Level Structure
This is **Pluto Mobile Wallet** - a comprehensive Solana-based mobile wallet built with React Native and Expo. The project consists of two main parts:

1. **Mobile App** (root directory) - React Native Expo app with extensive Solana DeFi integrations
2. **Backend Server** (`/server` directory) - Express.js TypeScript server providing APIs for token operations, social features, and blockchain interactions

### Mobile App Architecture

#### State Management
- **Redux Toolkit** with persistence via `redux-persist`
- Store located at `src/shared/state/store.ts`
- Key state slices: auth, portfolio, transactions, tokenDetails, perpsPositions, walletCustomization
- Persisted slices: auth, transaction, walletCustomization
- Non-persisted (ephemeral): portfolio, notifications, tokenDetails, profile data

#### Navigation Structure
- **React Navigation v6** with stack-based navigation
- Main entry: `src/shared/navigation/RootNavigator.tsx`
- Tab-based main interface: `src/shared/navigation/MainTabs.tsx`
- Auth flow: IntroScreen → LoginScreen → MainTabs (when authenticated)

#### Module-Based Architecture
Key feature modules in `src/modules/`:
- `wallet-providers/` - Multi-wallet support (Privy, Dynamic, Turnkey, Mobile Wallet Adapter)
- `swap/` - Token swapping via Jupiter and PumpSwap
- `pump-fun/` - Pump.fun ecosystem integration
- `raydium/` - Raydium DEX integration
- `meteora/` - Meteora protocol integration
- `token-mill/` - Custom token creation with bonding curves
- `moonpay/` - Fiat on/off-ramps
- `nft/` - NFT display and management
- `data-module/` - On-chain data fetching and management

#### Core Services (`src/shared/services/`)
- `driftService.ts` - Perpetuals trading via Drift Protocol
- `dataPrefetchService.ts` - Background data loading optimization
- `swapDataCache.ts` - Token data caching for swap operations
- `notificationService.ts` - Push notifications and alerts
- `walletCustomizationService.ts` - Wallet appearance customization

### Backend Server Architecture

#### Core APIs
- **TokenMill** - Custom token creation, market management, bonding curves
- **Swap Integration** - Jupiter DEX and PumpSwap APIs
- **Social Features** - User profiles, referral system
- **Storage** - IPFS via Pinata, Google Cloud Storage
- **Wallet Management** - Turnkey API integration

#### Database
- **PostgreSQL** with migrations in `server/src/db/`
- Key entities: users, tokens, referrals, notifications

## Key Dependencies & Integrations

### Solana Ecosystem
- `@solana/web3.js` - Core Solana blockchain interactions
- `@solana/spl-token` - SPL token operations
- `@drift-labs/sdk` - Perpetuals trading
- `@raydium-io/raydium-sdk-v2` - Raydium DEX
- `@pump-fun/pump-sdk` - Pump.fun token launches

### Wallet Providers
- `@privy-io/expo` - Embedded wallet with social login
- `@dynamic-labs/react-native-extension` - Multi-wallet support
- `@turnkey/react-native-passkey-stamper` - Passkey-based wallet
- `@solana-mobile/mobile-wallet-adapter-protocol` - External wallet connections

### UI & Animation
- `react-native-reanimated` - High-performance animations
- `@shopify/react-native-skia` - Advanced graphics and charts
- `lottie-react-native` - Vector animations
- `react-native-svg` - SVG support

## Development Mode
The app supports two modes controlled by the `--dev` flag:
- **Standard Mode**: Production-like experience  
- **Development Mode**: Enhanced debugging, missing env var handling, auth bypass options

Access dev mode via the green "DEV MODE" indicator at the bottom of the screen in development builds.

## Environment Variables
Critical env vars for mobile app (`.env.local`):
- `PRIVY_APP_ID`, `PRIVY_CLIENT_ID` - Privy wallet integration
- `DYNAMIC_ENVIRONMENT_ID` - Dynamic wallet support
- `HELIUS_API_KEY`, `HELIUS_RPC_CLUSTER` - Solana RPC access
- `SERVER_URL` - Backend server endpoint
- `OPENAI_API_KEY` - AI chat features

## Testing
No comprehensive test suite currently exists. The project includes a basic test file (`test-usd-conversion.js`) but no formal testing framework is configured.

## Common Development Patterns

### Navigation
Use the custom hook `useAppNavigation()` for type-safe navigation with the `RootStackParamList` interface.

### State Management
- Use `useAppDispatch()` and `useAppSelector()` from `src/shared/hooks/useReduxHooks.ts`
- Keep heavy data in non-persisted slices to avoid storage bloat
- Use middleware for cross-cutting concerns (e.g., transaction history)

### Service Initialization
Services are initialized in `App.tsx` with proper cleanup handling. Background services like Drift initialize asynchronously to avoid blocking the main thread.

### Error Handling
- Use `CustomToast` component for user-facing messages
- Transaction errors are handled via `TransactionNotification`
- Development mode provides enhanced error visibility