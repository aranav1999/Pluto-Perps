import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { SERVER_URL } from '@env';

export interface LaunchedToken {
  id?: string;
  address: string;
  name: string;
  symbol: string;
  metadataURI?: string;
  creatorId: string;
  createdAt?: string;
  initialPrice: number;
  currentPrice?: number;
  priceChange24h?: number;
  totalSupply: string;
  holders?: number;
  protocolType: 'pumpfun' | 'raydium' | 'tokenmill' | 'meteora';
  // Additional fields from launch
  txSignature?: string;
  imageUri?: string;
  description?: string;
  twitter?: string;
  telegram?: string;
  website?: string;
}

export interface LaunchedTokensState {
  tokens: LaunchedToken[];
  loading: boolean;
  error: string | null;
  savingToDb: boolean;
  saveError: string | null;
}

const initialState: LaunchedTokensState = {
  tokens: [],
  loading: false,
  error: null,
  savingToDb: false,
  saveError: null,
};

// Async thunk to save token to database
export const saveTokenToDatabase = createAsyncThunk(
  'launchedTokens/saveToDatabase',
  async (tokenData: LaunchedToken, { rejectWithValue }) => {
    try {
      console.log('[saveTokenToDatabase] Saving token:', tokenData);
      
      const response = await fetch(`${SERVER_URL}/api/tokens`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          address: tokenData.address,
          name: tokenData.name,
          symbol: tokenData.symbol,
          metadataURI: tokenData.metadataURI,
          creatorId: tokenData.creatorId,
          initialPrice: tokenData.initialPrice,
          currentPrice: tokenData.currentPrice || tokenData.initialPrice,
          priceChange24h: tokenData.priceChange24h || 0,
          totalSupply: tokenData.totalSupply,
          holders: tokenData.holders || 0,
          protocolType: tokenData.protocolType,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      console.log('[saveTokenToDatabase] Success:', result);

      if (!result.success) {
        throw new Error(result.error || 'Failed to save token');
      }

      return result.token;
    } catch (error: any) {
      console.error('[saveTokenToDatabase] Error:', error);
      return rejectWithValue(error.message || 'Failed to save token to database');
    }
  }
);

// Async thunk to fetch user's launched tokens
export const fetchUserLaunchedTokens = createAsyncThunk(
  'launchedTokens/fetchUserTokens',
  async (userId: string, { rejectWithValue }) => {
    try {
      console.log('[fetchUserLaunchedTokens] Fetching tokens for user:', userId);
      
      const response = await fetch(`${SERVER_URL}/api/tokens/user/${userId}`);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      console.log('[fetchUserLaunchedTokens] Success:', result);

      if (!result.success) {
        throw new Error(result.error || 'Failed to fetch tokens');
      }

      return result.tokens;
    } catch (error: any) {
      console.error('[fetchUserLaunchedTokens] Error:', error);
      return rejectWithValue(error.message || 'Failed to fetch user tokens');
    }
  }
);

const launchedTokensSlice = createSlice({
  name: 'launchedTokens',
  initialState,
  reducers: {
    // Add a token to local state (before saving to DB)
    addLaunchedToken: (state, action: PayloadAction<LaunchedToken>) => {
      const existingIndex = state.tokens.findIndex(
        token => token.address === action.payload.address
      );
      
      if (existingIndex >= 0) {
        // Update existing token
        state.tokens[existingIndex] = { ...state.tokens[existingIndex], ...action.payload };
      } else {
        // Add new token
        state.tokens.unshift(action.payload);
      }
    },

    // Update a token in local state
    updateLaunchedToken: (state, action: PayloadAction<{ address: string; updates: Partial<LaunchedToken> }>) => {
      const index = state.tokens.findIndex(token => token.address === action.payload.address);
      if (index >= 0) {
        state.tokens[index] = { ...state.tokens[index], ...action.payload.updates };
      }
    },

    // Clear error states
    clearErrors: (state) => {
      state.error = null;
      state.saveError = null;
    },

    // Clear all tokens (for logout etc.)
    clearLaunchedTokens: (state) => {
      state.tokens = [];
      state.error = null;
      state.saveError = null;
    },
  },
  extraReducers: (builder) => {
    // Save token to database
    builder
      .addCase(saveTokenToDatabase.pending, (state) => {
        state.savingToDb = true;
        state.saveError = null;
      })
      .addCase(saveTokenToDatabase.fulfilled, (state, action) => {
        state.savingToDb = false;
        
        // Update the token in local state with the database response
        const dbToken = action.payload;
        if (dbToken) {
          const index = state.tokens.findIndex(token => token.address === dbToken.address);
          if (index >= 0) {
            state.tokens[index] = { ...state.tokens[index], ...dbToken };
          }
        }
      })
      .addCase(saveTokenToDatabase.rejected, (state, action) => {
        state.savingToDb = false;
        state.saveError = action.payload as string;
      });

    // Fetch user tokens
    builder
      .addCase(fetchUserLaunchedTokens.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchUserLaunchedTokens.fulfilled, (state, action) => {
        state.loading = false;
        state.tokens = action.payload || [];
      })
      .addCase(fetchUserLaunchedTokens.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export const {
  addLaunchedToken,
  updateLaunchedToken,
  clearErrors,
  clearLaunchedTokens,
} = launchedTokensSlice.actions;

export default launchedTokensSlice.reducer; 