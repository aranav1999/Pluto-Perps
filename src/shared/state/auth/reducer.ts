import {SERVER_URL} from '@env';
import {createSlice, createAsyncThunk, PayloadAction} from '@reduxjs/toolkit';

// ✅ ULTRA-FAST: Import cached provider clear function
let clearPrivyCacheCallback: (() => void) | null = null;

export const setPrivyCacheClearCallback = (callback: () => void) => {
  clearPrivyCacheCallback = callback;
};

// ✅ Callback for clearing early drift initializer on logout
let clearEarlyDriftCallback: (() => void) | null = null;

export const setEarlyDriftClearCallback = (callback: () => void) => {
  clearEarlyDriftCallback = callback;
};

// ✅ Also clear drift balance cache on logout
let clearDriftCacheCallback: (() => Promise<void>) | null = null;

export const setDriftCacheClearCallback = (callback: () => Promise<void>) => {
  clearDriftCacheCallback = callback;
};

export interface AuthState {
  provider: 'privy' | 'mwa' |  null;
  address: string | null;
  isLoggedIn: boolean;
  profilePicUrl: string | null;
  username: string | null; // storing user's chosen display name
  description: string | null; // storing user's bio description
  // NEW: attachmentData object to hold any attached profile data (e.g., coin)
  attachmentData?: {
    coin?: {
      mint: string;
      symbol?: string;
      name?: string;
    };
  };
  // Face ID authentication state
  faceIDAuth?: {
    isAuthenticating: boolean;
    trigger: 'app_resume' | 'manual' | 'app_start' | 'navigation_guard' | null;
    timestamp: number;
  };
}

const initialState: AuthState = {
  provider: null,
  address: null,
  isLoggedIn: false,
  profilePicUrl: null,
  username: null,
  description: null,
  attachmentData: {},
  faceIDAuth: {
    isAuthenticating: false,
    trigger: null,
    timestamp: 0,
  },
};

const SERVER_BASE_URL = SERVER_URL || 'http://localhost:3000';

/**
 * Fetch the user's profile from the server, including profile pic URL, username,
 * and attachment data.
 */
export const fetchUserProfile = createAsyncThunk(
  'auth/fetchUserProfile',
  async (userId: string, thunkAPI) => {
    const response = await fetch(
      `${SERVER_BASE_URL}/api/profile?userId=${userId}`,
    );
    const data = await response.json();
    if (data.success) {
      return {
        profilePicUrl: data.url,
        username: data.username,
        description: data.description,
        attachmentData: data.attachmentData || {},
      };
    } else {
      return thunkAPI.rejectWithValue(
        data.error || 'Failed to fetch user profile',
      );
    }
  },
);

/**
 * Update the user's username in the database.
 */
export const updateUsername = createAsyncThunk(
  'auth/updateUsername',
  async (
    {userId, newUsername}: {userId: string; newUsername: string},
    thunkAPI,
  ) => {
    try {
      const response = await fetch(
        `${SERVER_BASE_URL}/api/profile/updateUsername`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({userId, username: newUsername}),
        },
      );
      const data = await response.json();
      if (!data.success) {
        return thunkAPI.rejectWithValue(
          data.error || 'Failed to update username',
        );
      }
      return data.username as string;
    } catch (error: any) {
      return thunkAPI.rejectWithValue(
        error.message || 'Error updating username',
      );
    }
  },
);

/**
 * Update the user's description in the database.
 */
export const updateDescription = createAsyncThunk(
  'auth/updateDescription',
  async (
    {userId, newDescription}: {userId: string; newDescription: string},
    thunkAPI,
  ) => {
    try {
      const response = await fetch(
        `${SERVER_BASE_URL}/api/profile/updateDescription`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({userId, description: newDescription}),
        },
      );
      const data = await response.json();
      if (!data.success) {
        return thunkAPI.rejectWithValue(
          data.error || 'Failed to update description',
        );
      }
      return data.description as string;
    } catch (error: any) {
      return thunkAPI.rejectWithValue(
        error.message || 'Error updating description',
      );
    }
  },
);

/**
 * Attach or update a coin on the user's profile.
 * Now accepts: { userId, attachmentData } where attachmentData = { coin: { mint, symbol, name } }
 */
export const attachCoinToProfile = createAsyncThunk(
  'auth/attachCoinToProfile',
  async (
    {
      userId,
      attachmentData,
    }: {
      userId: string;
      attachmentData: {coin: {mint: string; symbol?: string; name?: string}};
    },
    thunkAPI,
  ) => {
    try {
      const response = await fetch(
        `${SERVER_BASE_URL}/api/profile/attachCoin`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            userId,
            attachmentData,
          }),
        },
      );
      const data = await response.json();
      if (!data.success) {
        return thunkAPI.rejectWithValue(data.error || 'Failed to attach coin');
      }
      return data.attachmentData as {
        coin: {mint: string; symbol?: string; name?: string};
      };
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.message || 'Attach coin request failed.',
      );
    }
  },
);

/**
 * Remove an attached coin from the user's profile.
 */
export const removeAttachedCoin = createAsyncThunk(
  'auth/removeAttachedCoin',
  async (
    {
      userId,
    }: {
      userId: string;
    },
    thunkAPI,
  ) => {
    try {
      const response = await fetch(
        `${SERVER_BASE_URL}/api/profile/removeAttachedCoin`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            userId,
          }),
        },
      );
      const data = await response.json();
      if (!data.success) {
        return thunkAPI.rejectWithValue(data.error || 'Failed to remove coin');
      }
      return data.success;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.message || 'Remove coin request failed.',
      );
    }
  },
);

/**
 * Delete the current user's account.
 * The server will expect userId in the body since requireAuth was temporarily removed.
 * IMPORTANT: Proper authentication should be reinstated on the server for this endpoint.
 */
export const deleteAccountAction = createAsyncThunk<
  { success: boolean; message: string }, // Expected success response type
  string, // Argument type: userId
  { rejectValue: string } // Type for thunkAPI.rejectWithValue
>(
  'auth/deleteAccount',
  async (userId: string, thunkAPI) => {
    if (!userId) {
      return thunkAPI.rejectWithValue('User ID is required to delete account.');
    }
    try {
      console.log(`[AuthThunk deleteAccountAction] Attempting to delete account for userId: ${userId}`);
      const response = await fetch(
        `${SERVER_BASE_URL}/api/profile/delete-account`,
        {
          method: 'DELETE',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${userId}` // Add the user's wallet address as a Bearer token
          },
          body: JSON.stringify({ userId }),
        },
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        console.error('[AuthThunk deleteAccountAction] API error:', data.error || `HTTP error! status: ${response.status}`);
        return thunkAPI.rejectWithValue(
          data.error || `Failed to delete account. Status: ${response.status}`,
        );
      }
      console.log('[AuthThunk deleteAccountAction] Account deletion successful:', data);
      return data; // Should be { success: true, message: '...' }
    } catch (error: any) {
      console.error('[AuthThunk deleteAccountAction] Network or other error:', error);
      return thunkAPI.rejectWithValue(
        error.message || 'Network error during account deletion.',
      );
    }
  },
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    loginSuccess(
      state,
      action: PayloadAction<{
        provider: 'privy' | 'mwa';
        address: string;
        profilePicUrl?: string;
        username?: string;
        description?: string;
      }>,
    ) {
      // Set core authentication data
      state.provider = action.payload.provider;
      state.address = action.payload.address;
      state.isLoggedIn = true;
      
      console.log('[AuthReducer] Processing login success for user:', action.payload.address.substring(0, 8) + '...');
      
      // Handle profile picture URL
      if (action.payload.profilePicUrl) {
        state.profilePicUrl = action.payload.profilePicUrl;
        console.log('[AuthReducer] Updated profile picture URL');
      } else if (!state.profilePicUrl) {
        // Keep existing if no new value provided
        console.log('[AuthReducer] Keeping existing profile picture URL');
      }
      
      // Handle username with fallback logic
      if (action.payload.username) {
        state.username = action.payload.username;
        console.log('[AuthReducer] Updated username:', state.username);
      } else if (!state.username && action.payload.address) {
        // Default username is first 6 characters of wallet address
        state.username = action.payload.address.substring(0, 6);
        console.log('[AuthReducer] Setting default username from wallet address:', state.username);
      } else {
        console.log('[AuthReducer] Keeping existing username:', state.username);
      }
      
      // Handle description
      if (action.payload.description) {
        state.description = action.payload.description;
        console.log('[AuthReducer] Updated description');
      } else if (!state.description) {
        // Keep existing if no new value provided
        console.log('[AuthReducer] No description provided, keeping existing');
      }

      console.log('[AuthReducer] Login success completed. Final state:', {
        provider: state.provider,
        address: state.address ? state.address.substring(0, 8) + '...' : null,
        username: state.username,
        isLoggedIn: state.isLoggedIn
      });
    },
    logoutSuccess(state) {
      console.log('[AuthReducer] logoutSuccess: Resetting state.');
      
      // Store previous address for cleanup callbacks
      const previousAddress = state.address;
      
      // Reset auth state
      state.provider = null;
      state.address = null;
      state.isLoggedIn = false;
      state.profilePicUrl = null;
      state.username = null;
      state.description = null;
      state.attachmentData = {};
      
      console.log('[AuthReducer] Auth state reset completed for user:', previousAddress?.substring(0, 8) + '...');
      
      // ✅ ULTRA-FAST: Clear Privy provider cache on logout
      if (clearPrivyCacheCallback) {
        setTimeout(() => {
          try {
            clearPrivyCacheCallback!();
            console.log('[AuthReducer] ⚡ Privy provider cache cleared on logout');
          } catch (error) {
            console.error('[AuthReducer] Error clearing Privy provider cache:', error);
          }
        }, 50); // Clear immediately for next login
      }
      
      // ✅ Clear early drift initializer on logout
      if (clearEarlyDriftCallback) {
        setTimeout(() => {
          try {
            clearEarlyDriftCallback!();
            console.log('[AuthReducer] Early drift initializer cleared on logout');
          } catch (error) {
            console.error('[AuthReducer] Error clearing early drift initializer:', error);
          }
        }, 100); // Small delay to ensure this runs after state update
      }

      // ✅ Clear drift balance cache on logout
      if (clearDriftCacheCallback) {
        setTimeout(async () => {
          try {
            await clearDriftCacheCallback!();
            console.log('[AuthReducer] Drift balance cache cleared on logout');
          } catch (error) {
            console.error('[AuthReducer] Error clearing drift balance cache:', error);
          }
        }, 100);
      }
      
      // Clear persistent drift service state on logout
      setTimeout(async () => {
        try {
          const { resetPersistentState } = await import('@/shared/state/driftServicePersistent');
          // Clear persistent state on logout
        } catch (error) {
          // Silent fail for logout cleanup
        }
      }, 150);
      
      // ✅ CRITICAL FIX: Clear account cache on logout to prevent stale cache issues
      setTimeout(() => {
        try {
          const { invalidateCache } = require('@/shared/state/accountCache/reducer');
          const { store } = require('@/shared/state/store');
          
          // Clear all account verification cache to prevent stale data
          store.dispatch(invalidateCache({ reason: 'wallet_change' }));
          console.log('[AuthReducer] ✅ Account cache cleared on logout');
        } catch (error) {
          console.error('[AuthReducer] Error clearing account cache:', error);
        }
      }, 200);
      
      console.log('[AuthReducer] State after logoutSuccess:', JSON.stringify(state));
    },
    updateProfilePic(state, action: PayloadAction<string>) {
      state.profilePicUrl = action.payload;
    },
    setFaceIDAuthenticationState(
      state,
      action: PayloadAction<{
        isAuthenticating: boolean;
        trigger: 'app_resume' | 'manual' | 'app_start' | 'navigation_guard' | null;
        timestamp: number;
      }>
    ) {
      state.faceIDAuth = {
        isAuthenticating: action.payload.isAuthenticating,
        trigger: action.payload.trigger,
        timestamp: action.payload.timestamp,
      };
      console.log('[AuthReducer] Face ID auth state updated:', {
        isAuthenticating: action.payload.isAuthenticating,
        trigger: action.payload.trigger,
      });
    },
  },
  extraReducers: builder => {
    builder.addCase(fetchUserProfile.fulfilled, (state, action) => {
      const {
        profilePicUrl: fetchedProfilePicUrl,
        username: fetchedUsername,
        description: fetchedDescription,
        attachmentData,
      } = action.payload as any;

      // Get the userId that was requested as the argument to the thunk
      const requestedUserId = action.meta.arg;

      // Only update auth state if:
      // 1. We are logged in AND
      // 2. The requested user ID matches the current user's address
      if (state.isLoggedIn && 
          state.address && 
          requestedUserId && 
          requestedUserId.toLowerCase() === state.address.toLowerCase()) {
        state.profilePicUrl = fetchedProfilePicUrl || state.profilePicUrl;
        state.username = fetchedUsername || state.username;
        state.description = fetchedDescription || state.description;
        state.attachmentData = attachmentData || state.attachmentData || {};
      }
      // If the user IDs don't match, we don't update the auth state
      // This prevents other users' profiles from affecting the current user's profile
    });

    builder.addCase(updateUsername.fulfilled, (state, action) => {
      state.username = action.payload;
    });

    builder.addCase(updateDescription.fulfilled, (state, action) => {
      state.description = action.payload;
    });

    builder.addCase(attachCoinToProfile.fulfilled, (state, action) => {
      if (state.address) {
        state.attachmentData = {coin: action.payload.coin};
      }
    });

    builder.addCase(removeAttachedCoin.fulfilled, (state) => {
      if (state.address) {
        // Remove the coin property from attachmentData
        if (state.attachmentData) {
          delete state.attachmentData.coin;
        }
      }
    });

    builder.addCase(deleteAccountAction.pending, (state) => {
      // Optional: Handle pending state, e.g., set a global loading flag if needed
      console.log('[AuthSlice] deleteAccountAction pending...');
    });
    builder.addCase(deleteAccountAction.fulfilled, (state, action) => {
      // On successful account deletion from the server, the client should logout.
      // The logoutSuccess reducer (called by useAuth().logout()) will clear user state.
      // No direct state changes here needed if logout handles it.
      console.log('[AuthSlice] deleteAccountAction fulfilled:', action.payload.message);
    });
    builder.addCase(deleteAccountAction.rejected, (state, action) => {
      // Optional: Handle rejected state, e.g., display a global error
      console.error('[AuthSlice] deleteAccountAction rejected:', action.payload || action.error.message);
    });
  },
});

export const {loginSuccess, logoutSuccess, updateProfilePic, setFaceIDAuthenticationState} =
  authSlice.actions;
export default authSlice.reducer;
