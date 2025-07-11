# Perps Positions Redux State

This module manages perpetual futures positions state using Redux, providing centralized state management for all perps position data across the application.

## Features

- ✅ **Centralized State Management**: All perps positions data in Redux store
- ✅ **Automatic Caching**: 2-minute cache with smart invalidation
- ✅ **Loading States**: Per-wallet loading states for better UX
- ✅ **Error Handling**: Comprehensive error states and recovery
- ✅ **Type Safety**: Full TypeScript support
- ✅ **Real-time Updates**: Position prices and PnL updates

## Architecture

```
src/shared/state/perpsPositions/
├── types.ts          # TypeScript interfaces
├── reducer.ts        # Redux slice with async thunks
├── selectors.ts      # Memoized selectors for performance
├── index.ts          # Module exports
└── README.md         # This documentation
```

## State Structure

```typescript
interface PerpsPositionsState {
  // Positions data indexed by wallet address
  positions: Record<string, Position[]>;
  
  // Loading states indexed by wallet address
  loading: Record<string, boolean>;
  
  // Error states indexed by wallet address
  error: Record<string, string | null>;
  
  // Last fetch timestamp indexed by wallet address
  lastFetched: Record<string, number>;
  
  // Track if drift service is ready
  isDriftServiceReady: boolean;
  
  // Track if user has account
  hasUserAccount: Record<string, boolean>;
}

interface Position {
  marketIndex: number;
  market: string;
  direction: 'LONG' | 'SHORT';
  leverage: number;
  collateral: number;
  entryPrice: number;
  currentPrice: number;
  pnlValue: number;
  pnlPercentage: number;
  takeProfitPrice: number | null;
  stopLossPrice: number | null;
  liquidationPrice: number;
  baseAssetAmount: number;
  notionalValue: number;
}
```

## Usage

### Basic Usage with Hook

```tsx
import { usePerpsPositions } from '@/screens/perps/hooks/usePerpsPositions';

function PerpsComponent() {
  const { markets } = usePerpsData();
  const hasUserAccount = true; // from your auth state
  
  const {
    positions,
    isLoadingPositions,
    fetchUserPositions,
    handleClosePosition,
    handleEditStopLoss,
  } = usePerpsPositions(markets, hasUserAccount);

  return (
    <View>
      {isLoadingPositions ? (
        <ActivityIndicator />
      ) : (
        positions.map(position => (
          <PositionCard
            key={position.marketIndex}
            position={position}
            onClose={() => handleClosePosition(position.marketIndex)}
            onEdit={() => handleEditStopLoss(position)}
          />
        ))
      )}
    </View>
  );
}
```

### Direct Redux Usage

```tsx
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { 
  fetchUserPositions,
  closePosition,
  selectPositionsByWallet,
  selectLoadingByWallet 
} from '@/shared/state/perpsPositions';

function DirectReduxComponent() {
  const dispatch = useAppDispatch();
  const walletAddress = useAppSelector(state => state.auth.address);
  
  const positions = useAppSelector(state => 
    selectPositionsByWallet(state, walletAddress)
  );
  const isLoading = useAppSelector(state => 
    selectLoadingByWallet(state, walletAddress)
  );

  const refreshPositions = () => {
    if (walletAddress) {
      dispatch(fetchUserPositions({ 
        walletAddress, 
        forceRefresh: true 
      }));
    }
  };

  return (
    <Button onPress={refreshPositions}>
      Refresh Positions
    </Button>
  );
}
```

## Actions

### Async Actions (Thunks)

- `fetchUserPositions({ walletAddress, forceRefresh? })`: Fetch positions from Drift
- `closePosition({ walletAddress, marketIndex })`: Close a specific position

### Sync Actions

- `setDriftServiceReady(isReady)`: Update drift service status
- `clearPositions(walletAddress)`: Clear positions for a wallet
- `clearAllPositions()`: Clear all positions data
- `updatePositionPrices({ walletAddress, marketIndex, stopLoss, takeProfit })`: Update position prices
- `triggerPositionsRefresh(walletAddress)`: Force refresh on next fetch

## Selectors

### Basic Selectors

- `selectPositionsByWallet(state, walletAddress)`: Get positions for a wallet
- `selectLoadingByWallet(state, walletAddress)`: Get loading state
- `selectErrorByWallet(state, walletAddress)`: Get error state
- `selectHasUserAccountByWallet(state, walletAddress)`: Check if user has account
- `selectIsDriftServiceReady(state)`: Check if drift service is ready

### Computed Selectors

- `selectIsDataStaleByWallet(state, walletAddress)`: Check if cache is stale
- `selectPositionByMarketIndex(state, walletAddress, marketIndex)`: Get specific position
- `selectTotalPnlByWallet(state, walletAddress)`: Calculate total PnL
- `selectTotalCollateralByWallet(state, walletAddress)`: Calculate total collateral

## Caching Strategy

The state implements a 2-minute cache per wallet address:

```typescript
const CACHE_DURATION = 2 * 60 * 1000; // 2 minutes

// Cache is automatically checked in the fetchUserPositions thunk
// Force refresh bypasses cache
dispatch(fetchUserPositions({ 
  walletAddress, 
  forceRefresh: true 
}));
```

## Integration with Portfolio State

The perps positions state is now independent of the portfolio state. Previous integration through `lastPositionsRefreshTrigger` has been removed. Positions refresh is now handled directly through the perps positions actions.

### Migration Notes

If you were using `triggerPositionsRefresh` from portfolio state:

```typescript
// Old way (removed)
dispatch(portfolioActions.triggerPositionsRefresh());

// New way
dispatch(perpsPositionsActions.triggerPositionsRefresh(walletAddress));
```

## Error Handling

Errors are stored per wallet and can be accessed via selectors:

```typescript
const error = useAppSelector(state => 
  selectErrorByWallet(state, walletAddress)
);

if (error) {
  console.error('Position fetch error:', error);
}
```

## Performance Considerations

1. **Memoized Selectors**: All selectors use `createSelector` for optimal performance
2. **Per-Wallet State**: State is indexed by wallet address to support multi-wallet scenarios
3. **Smart Caching**: Reduces unnecessary API calls with 2-minute cache
4. **Parallel Fetching**: Position details are fetched in parallel for better performance

## Future Enhancements

- [ ] WebSocket integration for real-time position updates
- [ ] Background refresh for active positions
- [ ] Position history tracking
- [ ] Advanced filtering and sorting
- [ ] Export position data functionality 