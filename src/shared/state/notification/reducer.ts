import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface NotificationState {
  visible: boolean;
  message: string | null;
  type: 'success' | 'error';
  signature?: string;
  suppressTransactionNotifications: boolean; // NEW: Flag to suppress transaction notifications during account creation
}

const initialState: NotificationState = {
  visible: false,
  message: null,
  type: 'success',
  signature: undefined,
  suppressTransactionNotifications: false,
};

/**
 * Redux slice for transaction notifications
 */
const notificationSlice = createSlice({
  name: 'notification',
  initialState,
  reducers: {
    showSuccessNotification: (
      state,
      action: PayloadAction<{ message: string; signature?: string }>
    ) => {
      // Only show if not suppressed
      if (!state.suppressTransactionNotifications) {
        state.visible = true;
        state.message = action.payload.message;
        state.type = 'success';
        state.signature = action.payload.signature;
      }
    },
    showErrorNotification: (
      state,
      action: PayloadAction<{ message: string }>
    ) => {
      // Only show if not suppressed
      if (!state.suppressTransactionNotifications) {
        state.visible = true;
        state.message = action.payload.message;
        state.type = 'error';
        state.signature = undefined;
      }
    },
    clearNotification: (state) => {
      state.visible = false;
      state.message = null;
      // We keep the signature in case we need it
    },
    // NEW: Actions to control transaction notification suppression
    suppressTransactionNotifications: (state) => {
      state.suppressTransactionNotifications = true;
    },
    enableTransactionNotifications: (state) => {
      state.suppressTransactionNotifications = false;
    },
  },
});

export const {
  showSuccessNotification,
  showErrorNotification,
  clearNotification,
  suppressTransactionNotifications,
  enableTransactionNotifications,
} = notificationSlice.actions;

export default notificationSlice.reducer; 