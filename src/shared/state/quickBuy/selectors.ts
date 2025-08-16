import { RootState } from '../store';

export const selectQuickBuyAmount = (state: RootState): number =>
  state.quickBuy.amount;