## Pluto Mobile Wallet

A Solana mobile wallet built with React Native and Expo. This README reflects the current mobile app implementation in `src/`.

### Features

- Wallet and auth
  - Embedded wallets via Privy and Turnkey (passkeys)
  - External wallets via Solana Mobile MWA
  - Transaction router with priority/Jito modes and referral fees
- Swap
  - Jupiter integration (Ultra APIs, client-side quote/execute)
- Perps
  - Drift SDK integration (positions, orders, history helpers)
- Data and prices
  - Birdeye and Coingecko for token lists, prices, and portfolio lookups
- On-ramp
  - MoonPay widget and onramp screen
- App flows and utilities
  - Invite code, login, QR scanner, history, search, send/receive, referral earnings
  - Wallet customization and notifications

### Scripts

- `pnpm start` – Standard mode (Expo) with `scripts/start.js`
- `pnpm dev` – Dev mode (`npx expo start --dev`)
- `pnpm ios` / `pnpm android` – Build and run on device/simulator

Hotkeys during Expo dev server: `i` (iOS), `a` (Android), `r` (reload), `m` (menu), `d` (dev tools).

### Quick start

1) Install dependencies

```bash
pnpm install
```

2) Create `.env.local` in the project root (see Env Vars below)

3) Run

```bash
# Standard
pnpm start

# Dev tools enabled
pnpm dev

# Platform
pnpm ios
pnpm android
```

### Environment variables (mobile)

The app reads env via `@env` (configured in `babel.config.js`). Define these in `.env.local`:

```ini
# Network
CLUSTER=mainnet-beta
HELIUS_RPC_CLUSTER=mainnet
HELIUS_API_KEY=...
HELIUS_STAKED_URL=...
HELIUS_STAKED_API_KEY=...
FALLBACK_RPC=...              # optional fallback RPC

# Backend
SERVER_URL=https://your-server

# Jupiter
JUPITER_API_KEY=...
JUPITER_ULTRA_REFERRAL_ACCOUNT=...

# Data providers
BIRDEYE_API_KEY=...
COINGECKO_API_KEY=...

# Wallets / auth
PRIVY_APP_ID=...
PRIVY_CLIENT_ID=...
PRIVY_APP_SECRET=...          # used for account deletion flow

# Turnkey
TURNKEY_BASE_URL=https://api.turnkey.com
TURNKEY_RP_ID=host.exp.exponent
TURNKEY_RP_NAME=pluto
TURNKEY_ORGANIZATION_ID=...

# Payments
MOONPAY_API_KEY=...

# Fees
COMMISSION_WALLET=...

# Optional integrations
SENDSHOT_API_KEY=...
```

If a variable is missing, certain features are disabled but the app still runs. Use `pnpm dev` to enable developer tools and easier diagnostics.

### Project structure (mobile)

```
src/
├─ assets/                # images, svgs, animations, colors, typography
├─ components/            # app-level reusable components
├─ core/
│  ├─ profile/            # profile UI, services, types
│  └─ shared-ui/          # app header, drawers, trade card, token details
├─ modules/
│  ├─ data-module/        # data hooks/services (birdeye, coingecko, token utils)
│  ├─ moonpay/            # moonpay widget, onramp screen
│  ├─ referral/           # referral service
│  ├─ sendshot/           # sendshot screen/service
│  ├─ swap/               # jupiter swap UI and services
│  └─ wallet-providers/   # privy/turnkey/MWA providers, txn service
├─ screens/
│  ├─ Common/             # intro, login, invite, QR scanner, web view
│  ├─ History/
│  ├─ Home/
│  ├─ perps/              # drift perps UI (modals, controls, chart)
│  ├─ Referral/
│  ├─ Search/
│  ├─ SendFunds/
│  └─ Transfer/
├─ services/              # high-level flow managers (deposit/withdraw, drift feed)
└─ shared/
   ├─ components/         # shared UI (avatar, toasts, loaders)
   ├─ config/             # constants, customization, endpoints, keys
   ├─ contexts/
   ├─ hooks/
   ├─ i18n/
   ├─ navigation/
   ├─ services/           # transactions, drift, notifications, caches
   ├─ state/              # redux slices (portfolio, auth, token details, etc.)
   ├─ types/
   └─ utils/
```

### iOS and Android

- iOS: ensure CocoaPods is installed; `pnpm ios` will handle native build via Expo Run.
- Android: ensure Android SDK is installed; `pnpm android` builds and runs the app.

### Server (optional)

The mobile app expects `SERVER_URL` to a backend providing routes like:

- `/api/jupiter` (swap), `/api/tokens`, `/api/users`, `/api/referrals`, `/api/notifications`, `/api/wallet`, `/api/invite`, `/api/drift`, `/api/perps`

You can use the bundled `server/` folder or your own implementation. This README focuses on the mobile app.

### License

ISC

