import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { walletCustomizationService } from '@/shared/services/walletCustomizationService';

interface WalletCustomization {
  walletName: string;
  walletEmoji: string;
}

interface WalletCustomizationState {
  data: Record<string, WalletCustomization>; // Indexed by wallet address
  loading: Record<string, boolean>;
  error: Record<string, string | null>;
  lastFetched: Record<string, number>;
}

const initialState: WalletCustomizationState = {
  data: {},
  loading: {},
  error: {},
  lastFetched: {},
};

// Generate random sendEmoji image index (0-14 for 15 images)
const getRandomEmojiImage = (): string => {
  const randomIndex = Math.floor(Math.random() * 15);
  return `emoji_${randomIndex}`;
};

// Async thunk to fetch wallet customization
export const fetchWalletCustomization = createAsyncThunk(
  'walletCustomization/fetchWalletCustomization',
  async (walletAddress: string, { getState, rejectWithValue }) => {
    if (!walletAddress) {
      return rejectWithValue('Wallet address is required');
    }

    // Check cache first
    const state = getState() as { walletCustomization: WalletCustomizationState };
    const lastFetched = state.walletCustomization.lastFetched[walletAddress] || 0;
    const currentTime = Date.now();
    const cacheTime = 5 * 60 * 1000; // 5 minutes cache

    // Use cached data only if it's fresh and already has a sendEmoji image
    const cachedData = state.walletCustomization.data[walletAddress];
    const isFresh = currentTime - lastFetched < cacheTime;
    const hasValidEmojiImage = cachedData && cachedData.walletEmoji && cachedData.walletEmoji.startsWith('emoji_');
    
    if (cachedData && isFresh && hasValidEmojiImage) {
      return cachedData;
    }

    try {
      const data = await walletCustomizationService.getWalletCustomization(walletAddress);
      return {
        walletName: data.walletName || 'My Wallet',
        walletEmoji: data.walletEmoji || '', // Return empty string if no emoji, let hook handle random assignment
      };
    } catch (error: any) {
      console.error('Error fetching wallet customization:', error);
      // Return default values on error
      return {
        walletName: 'My Wallet',
        walletEmoji: '', // Empty string, let hook handle random assignment
      };
    }
  }
);

// Async thunk to save wallet customization
export const saveWalletCustomization = createAsyncThunk(
  'walletCustomization/saveWalletCustomization',
  async (
    { walletAddress, walletName, walletEmoji }: { 
      walletAddress: string; 
      walletName: string; 
      walletEmoji: string; 
    },
    { rejectWithValue }
  ) => {
    try {
      await walletCustomizationService.saveWalletCustomization(
        walletAddress,
        walletName,
        walletEmoji
      );
      
      return {
        walletAddress,
        walletName,
        walletEmoji,
      };
    } catch (error: any) {
      console.error('Error saving wallet customization:', error);
      return rejectWithValue(error.message || 'Failed to save wallet customization');
    }
  }
);

const walletCustomizationSlice = createSlice({
  name: 'walletCustomization',
  initialState,
  reducers: {
    // Clear customization data for a specific wallet
    clearWalletCustomization: (state, action: PayloadAction<string>) => {
      const walletAddress = action.payload;
      delete state.data[walletAddress];
      delete state.loading[walletAddress];
      delete state.error[walletAddress];
      delete state.lastFetched[walletAddress];
    },

    // Clear all customization data
    clearAllWalletCustomization: (state) => {
      state.data = {};
      state.loading = {};
      state.error = {};
      state.lastFetched = {};
    },

    // Clear error for a specific wallet
    clearError: (state, action: PayloadAction<string>) => {
      const walletAddress = action.payload;
      state.error[walletAddress] = null;
    },

    // Update customization data directly (for optimistic updates)
    updateWalletCustomization: (
      state, 
      action: PayloadAction<{ 
        walletAddress: string; 
        walletName: string; 
        walletEmoji: string; 
      }>
    ) => {
      const { walletAddress, walletName, walletEmoji } = action.payload;
      state.data[walletAddress] = { walletName, walletEmoji };
      state.lastFetched[walletAddress] = Date.now();
    },
  },
  extraReducers: (builder) => {
    // Handle fetchWalletCustomization
    builder
      .addCase(fetchWalletCustomization.pending, (state, action) => {
        const walletAddress = action.meta.arg;
        state.loading[walletAddress] = true;
        state.error[walletAddress] = null;
      })
      .addCase(fetchWalletCustomization.fulfilled, (state, action) => {
        const walletAddress = action.meta.arg;
        state.data[walletAddress] = action.payload;
        state.loading[walletAddress] = false;
        state.lastFetched[walletAddress] = Date.now();
      })
      .addCase(fetchWalletCustomization.rejected, (state, action) => {
        const walletAddress = action.meta.arg;
        state.loading[walletAddress] = false;
        state.error[walletAddress] = action.payload as string || 'Failed to fetch wallet customization';
      });

    // Handle saveWalletCustomization
    builder
      .addCase(saveWalletCustomization.pending, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        state.loading[walletAddress] = true;
        state.error[walletAddress] = null;
      })
      .addCase(saveWalletCustomization.fulfilled, (state, action) => {
        const { walletAddress, walletName, walletEmoji } = action.payload;
        state.data[walletAddress] = { walletName, walletEmoji };
        state.loading[walletAddress] = false;
        state.lastFetched[walletAddress] = Date.now();
      })
      .addCase(saveWalletCustomization.rejected, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        state.loading[walletAddress] = false;
        state.error[walletAddress] = action.payload as string || 'Failed to save wallet customization';
      });
  },
});

export const {
  clearWalletCustomization,
  clearAllWalletCustomization,
  clearError,
  updateWalletCustomization,
} = walletCustomizationSlice.actions;

export default walletCustomizationSlice.reducer;
export type { WalletCustomization, WalletCustomizationState }; 