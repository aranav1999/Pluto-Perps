# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Pluto is a React Native mobile wallet application focused on Solana DeFi protocols. It features multi-wallet support, extensive protocol integrations (19+ protocols), and a comprehensive trading interface.

**Tech Stack:** React Native 0.76.9 + Expo SDK 52, TypeScript, Redux Toolkit, PostgreSQL/Supabase, Node.js/Express backend

**Package Manager:** pnpm (required - v10.8.1)

## Development Commands

```bash
# Development
pnpm run dev          # Start with development mode tools (enhanced debugging)
pnpm start           # Standard Expo start
pnpm run android     # Run on Android
pnpm run ios         # Run on iOS

# Code Quality
pnpm run lint        # ESLint check (required before commits)

# Documentation
pnpm run docs:generate    # Generate TypeDoc documentation
pnpm run docs:convert     # Convert to Mintlify format

# Environment
pnpm run check-env       # Validate environment variables
```

**Development vs Standard Mode:**
- Use `pnpm run dev` for enhanced development experience with navigation helpers and error handling
- Standard mode provides production-like experience

## Code Architecture

### Modular Architecture
The codebase uses a feature-based modular architecture:

```
src/
├── modules/          # Protocol integrations (19+ protocols)
│   ├── wallet-providers/  # Multi-wallet support (Privy, Dynamic, Turnkey)
│   ├── swap/             # Jupiter swap integration
│   ├── pump-fun/         # Pump.fun launchpad
│   ├── raydium/          # Raydium DEX
│   ├── meteora/          # Meteora protocol
│   └── [other protocols]/
├── screens/          # UI screens and navigation flows
├── shared/           # Common utilities, hooks, services
│   ├── state/        # Redux store configuration
│   ├── services/     # Business logic & API clients
│   ├── hooks/        # Custom React hooks
│   └── navigation/   # Navigation configuration
└── core/             # Core app components
```

### Key Patterns

**State Management:** Redux Toolkit with feature-based slices:
- `auth/` - Authentication state
- `portfolio/` - User portfolio data
- `tokenDetails/` - Token information cache
- `transactionHistory/` - Transaction records
- `walletCustomization/` - UI customization

**Module Organization:** Each protocol module has its own:
- Service layer for API/blockchain interactions
- Hooks for React integration
- Types for TypeScript definitions
- Often includes its own README.md

**Styling:** StyleSheet objects co-located with components, centralized theme system in `src/assets/`

## Environment & Configuration

**Environment Variables:** All environments use `.env.local`. Run `pnpm run check-env` to validate setup.

**Key Configuration Files:**
- `tsconfig.json` - Path aliases (`@/*` → `src/*`)
- `metro.config.js` - SVG transformer, crypto polyfills, Node.js compatibility
- `babel.config.js` - React Native preset with dotenv plugin
- `app.json` - Expo configuration, permissions, deep linking
- `eas.json` - Build profiles for development/production/TestFlight

## Protocol Integration Architecture

The app integrates 19+ Solana protocols through a consistent pattern:
- **Wallet Abstraction:** Multi-provider system (Privy embedded, Dynamic, Turnkey, Solana Mobile MWA)
- **Data Sources:** Birdeye, CoinGecko, Rugcheck, Helius for real-time data
- **Trading:** Jupiter aggregator, Raydium, Meteora for DEX functionality
- **Specialized:** Pump.fun for meme tokens, Metaplex for NFTs, SendAI for chat

Each integration follows the modular pattern with services, hooks, and type definitions.

## Development Workflow

1. **Environment Setup:** Ensure `.env.local` exists with required variables
2. **Development Mode:** Use `pnpm run dev` for enhanced debugging
3. **Code Quality:** Run `pnpm run lint` before commits
4. **Testing:** Individual protocol modules can be tested through their respective screens
5. **Documentation:** Update module READMEs when modifying protocol integrations

## Key Technical Considerations

**Blockchain Interactions:** All Solana transactions go through wallet provider abstraction - never directly interact with private keys.

**Real-time Data:** WebSocket connections managed through data module services.

**Performance:** Uses React Native Reanimated for smooth animations, Redux Persist for state persistence.

**Navigation:** React Navigation v6 with deep linking support for referrals and protocol actions.

**Backend Integration:** Express server handles user data, portfolio tracking, and analytics through `/server` directory.