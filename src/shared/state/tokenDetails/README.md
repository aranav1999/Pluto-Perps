# Token Details State Management

## Overview

This module provides optimized token details management with Redux state, advanced caching, and performance optimizations to prevent unnecessary re-renders. When users click on tokens in the ManageTokensDrawer, it opens a detailed view with comprehensive token information.

## Features

- ✅ **Optimized Caching**: 5-minute TTL cache with intelligent invalidation
- ✅ **Parallel Data Fetching**: Jupiter, Helius, and Risk data fetched concurrently
- ✅ **Zero Re-renders**: Memoized selectors and components prevent unnecessary updates
- ✅ **Error Handling**: Comprehensive error states and fallbacks
- ✅ **Performance Monitoring**: Built-in cache hit/miss tracking
- ✅ **Clean API**: Simple hooks for common use cases

## Architecture

```
src/shared/state/tokenDetails/
├── reducer.ts          # Redux slice with async thunks
├── selectors.ts        # Memoized selectors for zero re-renders
└── README.md          # This documentation

src/shared/hooks/
└── useTokenDetails.ts  # Custom hooks for clean API

src/core/shared-ui/TokenDetailsDrawer/
├── OptimizedTokenDetailsDrawer.tsx  # Redux-connected component
└── TokenDetailsDrawer.styles.ts    # Existing styles (reused)
```

## Usage

### Basic Usage (Most Common)

```tsx
import { useOpenTokenDetails } from '@/shared/hooks/useTokenDetails';

function TokenList() {
  const openTokenDetails = useOpenTokenDetails();
  
  return (
    <TouchableOpacity onPress={() => openTokenDetails(tokenMint)}>
      <Text>{tokenName}</Text>
    </TouchableOpacity>
  );
}
```

### Advanced Usage with Full Control

```tsx
import { useTokenDetails } from '@/shared/hooks/useTokenDetails';

function AdvancedTokenComponent() {
  const {
    // State
    isDrawerVisible,
    selectedTokenMint,
    isLoading,
    error,
    
    // Data
    jupiterData,
    heliusData,
    riskReport,
    
    // Actions
    openToken,
    closeToken,
    refreshTokenData,
    clearCache,
    
    // Utils
    isTokenLoaded,
    isTokenCached,
  } = useTokenDetails();
  
  return (
    <View>
      <TouchableOpacity onPress={() => openToken(tokenMint)}>
        <Text>View Details</Text>
      </TouchableOpacity>
      
      {isLoading && <ActivityIndicator />}
      {error && <Text>Error: {error}</Text>}
      
      <Button onPress={() => refreshTokenData()}>Refresh</Button>
    </View>
  );
}
```

### Data-Only Usage (No Drawer)

```tsx
import { useTokenData } from '@/shared/hooks/useTokenDetails';

function TokenPreview({ tokenMint }: { tokenMint: string }) {
  const { tokenData, isLoaded, isCached, fetchData } = useTokenData(tokenMint);
  
  useEffect(() => {
    if (!isLoaded && !isCached) {
      fetchData(tokenMint);
    }
  }, [tokenMint, isLoaded, isCached, fetchData]);
  
  return (
    <View>
      {tokenData?.jupiterData && (
        <Text>{tokenData.jupiterData.name}</Text>
      )}
    </View>
  );
}
```

## Integration Points

### 1. ManageTokensDrawer Integration

The ManageTokensDrawer has been updated to make tokens clickable:

```tsx
// Each token item is now wrapped in TouchableOpacity
<TouchableOpacity 
  style={styles.tokenLeft}
  onPress={() => handleTokenPress(safeAddress)}
  activeOpacity={0.7}
>
  {/* Token UI */}
</TouchableOpacity>
```

### 2. HomeScreen Integration

The OptimizedTokenDetailsDrawer is added to HomeScreen:

```tsx
import OptimizedTokenDetailsDrawer from '@/core/shared-ui/TokenDetailsDrawer/OptimizedTokenDetailsDrawer';

export default function HomeScreen() {
  return (
    <View>
      {/* Other components */}
      
      <ManageTokensDrawer {...props} />
      <OptimizedTokenDetailsDrawer />
    </View>
  );
}
```

## Data Flow

```mermaid
graph TD
    A[User clicks token] --> B[openTokenDetails action]
    B --> C{Cache valid?}
    C -->|Yes| D[Use cached data]
    C -->|No| E[Fetch parallel data]
    E --> F[Jupiter API]
    E --> G[Helius API]
    E --> H[Risk Report API]
    F --> I[Update cache]
    G --> I
    H --> I
    I --> J[Render drawer]
    D --> J
```

## Performance Optimizations

### 1. Memoized Selectors
All selectors use `createSelector` to prevent unnecessary re-renders:

```tsx
export const selectCurrentTokenData = createSelector(
  [selectTokenDetailsState],
  (tokenDetails) => {
    const { selectedTokenMint, tokenDataCache } = tokenDetails;
    if (!selectedTokenMint) return null;
    return tokenDataCache[selectedTokenMint] || null;
  }
);
```

### 2. Component Memoization
All sub-components are wrapped with `React.memo`:

```tsx
const TokenImage = React.memo<TokenImageProps>(({ logoURI, isCollection, isNft }) => {
  // Component logic
});
```

### 3. Optimized Cache Strategy
- **5-minute TTL**: Balances freshness with performance
- **Parallel fetching**: All APIs called simultaneously
- **Smart invalidation**: Only refetch when necessary

### 4. Callback Memoization
All event handlers use `useCallback`:

```tsx
const handleClose = useCallback(() => {
  dispatch(closeTokenDetails());
}, [dispatch]);
```

## Error Handling

The system includes comprehensive error handling:

### API Errors
- Individual API failures don't block other data
- Graceful degradation when services are unavailable
- User-friendly error messages

### Cache Errors
- Automatic cache cleanup on corruption
- Fallback to fresh data fetch
- Error boundary protection

### Network Errors
- Retry logic for transient failures
- Offline state handling
- Progressive enhancement

## Testing Strategy

### Unit Tests
- Reducer actions and state transitions
- Selector memoization and correctness
- Cache TTL logic

### Integration Tests
- Full data flow from click to display
- Error scenario handling
- Performance regression detection

### Performance Tests
- Re-render counting
- Memory leak detection
- Cache hit ratio monitoring

## Performance Metrics

The implementation includes built-in performance monitoring:

### Cache Performance
- **Cache hit ratio**: Tracks % of cache hits vs fetches
- **Average fetch time**: Monitors API response times
- **Memory usage**: Tracks cache size and cleanup

### Render Performance
- **Re-render counting**: Detects unnecessary updates
- **Component mount time**: Measures initialization cost
- **Memory leaks**: Monitors component cleanup

## Configuration

### Cache TTL
```tsx
// In reducer.ts
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
```

### Parallel Fetch Timeout
```tsx
// In fetchAllTokenDetails thunk
const FETCH_TIMEOUT = 10000; // 10 seconds
```

### Error Retry Logic
```tsx
const MAX_RETRIES = 3;
const RETRY_DELAY = 1000; // 1 second
```

## Future Enhancements

### Planned Features
- [ ] Background data refresh
- [ ] Infinite scrolling for token lists
- [ ] Advanced filtering and search
- [ ] Real-time price updates
- [ ] Push notifications for price alerts

### Performance Improvements
- [ ] Service worker for offline support
- [ ] Image lazy loading optimization
- [ ] Virtual scrolling for large lists
- [ ] WebAssembly for heavy computations

## Migration from Legacy Implementation

### Breaking Changes
1. **Props interface**: New drawer doesn't take props directly
2. **State management**: All state moved to Redux
3. **Import paths**: New optimized components

### Migration Steps
1. Replace old TokenDetailsDrawer imports
2. Update state management to use Redux
3. Add OptimizedTokenDetailsDrawer to screen
4. Remove local state management
5. Test click-to-open functionality

### Backward Compatibility
The old TokenDetailsDrawer remains available for gradual migration. Both can coexist during transition.

## Troubleshooting

### Common Issues

#### Drawer not opening
- Verify OptimizedTokenDetailsDrawer is added to screen
- Check Redux store includes tokenDetails reducer
- Ensure token click handlers call openTokenDetails

#### Data not loading
- Check network connectivity
- Verify API keys are configured
- Monitor Redux DevTools for failed actions

#### Performance issues
- Check for missing React.memo wrappers
- Verify selectors use createSelector
- Monitor re-render counts in dev tools

### Debug Tools

#### Redux DevTools
Monitor actions and state changes:
```
tokenDetails/openTokenDetails
tokenDetails/fetchAllTokenDetails/pending
tokenDetails/fetchJupiterTokenData/fulfilled
```

#### Performance Profiler
Use React DevTools Profiler to identify unnecessary renders.

#### Cache Inspector
Add to component for cache debugging:
```tsx
console.log('Cache status:', isTokenCached(tokenMint));
console.log('Cache data:', getTokenData(tokenMint));
```

## Contributing

When contributing to this module:

1. **Maintain memoization**: Always use React.memo for components
2. **Use selectors**: Never access state directly
3. **Handle errors**: Include error boundaries and fallbacks
4. **Test performance**: Verify no unnecessary re-renders
5. **Update docs**: Keep this README current

### Code Style
- Use TypeScript for all files
- Follow existing naming conventions
- Include comprehensive JSDoc comments
- Add unit tests for new features 