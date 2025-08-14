import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { QuickBuyState } from './types';

const initialState: QuickBuyState = {
  amount: 0.1, // Default to 0.1 SOL
};

const quickBuySlice = createSlice({
  name: 'quickBuy',
  initialState,
  reducers: {
    setQuickBuyAmount: (state, action: PayloadAction<number>) => {
      state.amount = action.payload;
    },
    resetQuickBuyAmount: (state) => {
      state.amount = 0.1;
    },
  },
});

export const {
  setQuickBuyAmount,
  resetQuickBuyAmount,
} = quickBuySlice.actions;

export default quickBuySlice.reducer;