import React, { useEffect, useRef } from 'react';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { selectPnLModalState, selectShouldShowPnLModalForWallet, hidePnLModal } from '@/shared/state/perpsPositions';
import { PnLSummaryModal } from '@/screens/Home/components/PnLSummaryModal';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';

/**
 * ✅ SOLUTION: Global PnL Modal Manager
 * 
 * This component solves the "multiple modal instances" problem by:
 * 1. Mounting only ONE instance of PnLSummaryModal at the app level
 * 2. Managing visibility through Redux state only
 * 3. Preventing modal disappearing during screen transitions
 * 4. Ensuring consistent behavior across all screens
 * 
 * Usage: Mount this component once in App.tsx or root navigation
 */

interface GlobalPnLModalManagerProps {
  // Helper functions that are consistent across the app
  formatUsd: (value: number) => string;
  getProfitColor: (value: number) => string;
  getProfitPrefix: (value: number) => string;
}

export const GlobalPnLModalManager: React.FC<GlobalPnLModalManagerProps> = ({
  formatUsd,
  getProfitColor,
  getProfitPrefix,
}) => {
  const dispatch = useAppDispatch();
  const walletAddress = useAppSelector((state) => state.auth.address);
  const pnlModalState = useAppSelector(selectPnLModalState);
  const shouldShowPnLModal = useAppSelector(state =>
    walletAddress ? selectShouldShowPnLModalForWallet(state, walletAddress) : false
  );
  const { refreshPerpBalanceOnly } = useBalanceRefresh();
  const lastRefreshTimestampRef = useRef<number | null>(null);

  const handlePnLModalClose = () => {
    dispatch(hidePnLModal());
    console.log('🎯 GlobalPnLModalManager: PnL modal closed by user via Redux action');
  };

  // When realized PnL modal appears (position truly closed), refresh perp balance
  useEffect(() => {
    if (!shouldShowPnLModal) return;
    const ts = pnlModalState?.timestamp || null;
    const isRealized = pnlModalState?.isRealizedPnL === true;
    if (isRealized && ts && ts !== lastRefreshTimestampRef.current) {
      lastRefreshTimestampRef.current = ts;
      // Fire and forget; internal coordinator debounces and we don't block UI
      refreshPerpBalanceOnly().catch(() => { });
    }
  }, [shouldShowPnLModal, pnlModalState?.timestamp, pnlModalState?.isRealizedPnL, refreshPerpBalanceOnly]);

  return (
    <PnLSummaryModal
      isVisible={shouldShowPnLModal}
      position={pnlModalState.positionData}
      onClose={handlePnLModalClose}
      formatUsd={formatUsd}
      getProfitColor={getProfitColor}
      getProfitPrefix={getProfitPrefix}
    />
  );
};