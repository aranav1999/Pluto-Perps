# Launched Tokens Redux State

This module manages launched tokens state using Redux, providing seamless integration between PumpFun token launches and database storage.

## Features

- ✅ Automatically save tokens to database after PumpFun launch
- ✅ Local Redux state management for launched tokens
- ✅ Fetch user's launched tokens from database
- ✅ Type-safe with TypeScript
- ✅ Error handling for both local state and database operations
- ✅ Loading states for better UX

## Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   usePumpFun    │    │ useLaunchedTokens│    │    Database     │
│                 │    │                  │    │                 │
│  launchToken()  ├────┤ handleTokenLaunched() ├──► saveToDatabase()
│                 │    │                  │    │                 │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                              │
                              ▼
                       ┌──────────────────┐
                       │  Redux Store     │
                       │                  │
                       │ - tokens[]       │
                       │ - loading        │
                       │ - error          │
                       │ - savingToDb     │
                       └──────────────────┘
```

## Usage

### 1. Basic Setup

The Redux store is already configured with the `launchedTokensReducer`. No additional setup required.

### 2. Launch a Token (Automatic DB Save)

```tsx
import {usePumpFun} from '@/modules/pump-fun/hooks/usePumpFun';

function TokenLaunchComponent() {
  const {launchToken, savingToDb} = usePumpFun();

  const handleLaunch = async () => {
    try {
      // This will automatically save to database after successful launch
      const result = await launchToken({
        tokenName: 'My Token',
        tokenSymbol: 'MTK',
        description: 'A great token',
        imageUri: 'https://example.com/image.png',
        solAmount: 0.1,
        onStatusUpdate: status => console.log(status),
      });

      console.log('Token launched and saved:', result);
    } catch (error) {
      console.error('Launch failed:', error);
    }
  };

  return (
    <TouchableOpacity onPress={handleLaunch} disabled={savingToDb}>
      <Text>{savingToDb ? 'Launching...' : 'Launch Token'}</Text>
    </TouchableOpacity>
  );
}
```

### 3. View Launched Tokens

```tsx
import {useLaunchedTokens} from '@/shared/hooks/useLaunchedTokens';

function MyTokensComponent() {
  const {tokens, loading, error, fetchUserTokens} = useLaunchedTokens();

  useEffect(() => {
    // Fetch tokens when component mounts
    fetchUserTokens().catch(console.error);
  }, []);

  if (loading) return <Text>Loading tokens...</Text>;
  if (error) return <Text>Error: {error}</Text>;

  return (
    <FlatList
      data={tokens}
      keyExtractor={item => item.address}
      renderItem={({item}) => (
        <View>
          <Text>
            {item.name} ({item.symbol})
          </Text>
          <Text>Address: {item.address}</Text>
          <Text>Price: ${item.currentPrice}</Text>
        </View>
      )}
    />
  );
}
```

### 4. Manual Token Management

```tsx
import {useLaunchedTokens} from '@/shared/hooks/useLaunchedTokens';

function TokenManagementComponent() {
  const {addAndSaveToken, updateToken, clearAllErrors, saveError} =
    useLaunchedTokens();

  const handleManualAdd = async () => {
    try {
      await addAndSaveToken({
        address: 'token_mint_address',
        name: 'Manual Token',
        symbol: 'MAN',
        initialPrice: 0.001,
        totalSupply: '1000000',
        protocolType: 'pumpfun',
      });
    } catch (error) {
      console.error('Failed to add token:', error);
    }
  };

  const handleUpdatePrice = () => {
    updateToken('token_mint_address', {
      currentPrice: 0.002,
      priceChange24h: 100, // 100% increase
    });
  };

  return (
    <View>
      <Button title="Add Manual Token" onPress={handleManualAdd} />
      <Button title="Update Price" onPress={handleUpdatePrice} />
      {saveError && (
        <View>
          <Text>Save Error: {saveError}</Text>
          <Button title="Clear Error" onPress={clearAllErrors} />
        </View>
      )}
    </View>
  );
}
```

## Redux State Structure

```typescript
interface LaunchedTokensState {
  tokens: LaunchedToken[]; // Array of launched tokens
  loading: boolean; // Loading state for API calls
  error: string | null; // Error from API calls
  savingToDb: boolean; // Saving to database state
  saveError: string | null; // Error from database operations
}

interface LaunchedToken {
  id?: string; // Database ID (optional for new tokens)
  address: string; // Token mint address
  name: string; // Token name
  symbol: string; // Token symbol
  metadataURI?: string; // Metadata URI
  creatorId: string; // Creator's wallet address
  createdAt?: string; // Creation timestamp
  initialPrice: number; // Initial price
  currentPrice?: number; // Current price
  priceChange24h?: number; // 24h price change percentage
  totalSupply: string; // Total token supply
  holders?: number; // Number of holders
  protocolType: 'pumpfun' | 'raydium' | 'tokenmill' | 'meteora';
  // Additional fields
  txSignature?: string; // Launch transaction signature
  imageUri?: string; // Token image URI
  description?: string; // Token description
  twitter?: string; // Twitter link
  telegram?: string; // Telegram link
  website?: string; // Website link
}
```

## Selectors

Use the provided selectors for efficient state access:

```typescript
import {useSelector} from 'react-redux';
import {
  selectLaunchedTokens,
  selectLaunchedTokenByAddress,
  selectLaunchedTokensByProtocol,
  selectRecentLaunchedTokens,
  selectLaunchedTokensCount,
  selectSavingToDb,
} from '@/shared/state/launchedTokens/selectors';

function ExampleComponent() {
  const allTokens = useSelector(selectLaunchedTokens);
  const pumpFunTokens = useSelector(state =>
    selectLaunchedTokensByProtocol(state, 'pumpfun'),
  );
  const recentTokens = useSelector(selectRecentLaunchedTokens);
  const tokenCount = useSelector(selectLaunchedTokensCount);
  const isSaving = useSelector(selectSavingToDb);

  // ... component logic
}
```

## API Integration

The module automatically integrates with your backend API:

- **POST** `/api/tokens` - Create a new token
- **GET** `/api/tokens/user/:userId` - Get user's tokens

Make sure your server endpoints match the expected format from the token controller.

## Error Handling

The module provides comprehensive error handling:

```typescript
const {error, saveError, clearAllErrors} = useLaunchedTokens();

// Handle fetch errors
if (error) {
  console.error('Failed to fetch tokens:', error);
}

// Handle save errors
if (saveError) {
  console.error('Failed to save token:', saveError);
}

// Clear all errors
clearAllErrors();
```

## Best Practices

1. **Always handle errors**: Both network and database operations can fail
2. **Use loading states**: Provide feedback during async operations
3. **Fetch on mount**: Load user tokens when the component mounts
4. **Clear on logout**: Call `clearAllTokens()` when user logs out
5. **Type safety**: Use the provided TypeScript interfaces

## Example Component

See `src/shared/examples/LaunchedTokensExample.tsx` for a complete working example.

## Troubleshooting

### Common Issues

1. **Tokens not saving to database**

   - Check if `SERVER_URL` environment variable is set
   - Verify the backend API is running
   - Check network connectivity

2. **Redux state not updating**

   - Ensure the reducer is properly added to the store
   - Check for TypeScript errors
   - Verify actions are being dispatched

3. **User address not found**
   - Make sure wallet is connected
   - Check `useAuth` hook is working properly

### Debug Logging

Enable detailed logging by checking the console for messages prefixed with:

- `[useLaunchedTokens]`
- `[saveTokenToDatabase]`
- `[fetchUserLaunchedTokens]`
- `[usePumpfun.launchToken]`
