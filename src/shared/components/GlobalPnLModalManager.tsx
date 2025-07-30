import React from 'react';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { selectPnLModalState, selectShouldShowPnLModalForWallet, hidePnLModal } from '@/shared/state/perpsPositions';
import { PnLSummaryModal } from '@/screens/Home/components/PnLSummaryModal';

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

  const handlePnLModalClose = () => {
    if (walletAddress) {
      dispatch(hidePnLModal({ walletAddress }));
      console.log('🎯 GlobalPnLModalManager: PnL modal closed by user via Redux action');
    }
  };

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