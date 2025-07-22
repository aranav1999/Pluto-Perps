import React from 'react';
import { PerpsCashShimmer } from '@/shared/components';

interface CashSectionProps {
    isDriftLoading: boolean;
    driftAvailableCollateral: number;
    driftUtilizedCollateral: number;
    driftUnrealizedProfit: number;
    formatUsd: (value: number) => string;
    getProfitColor: (value: number) => string;
    getProfitPrefix: (value: number) => string;
    onPress: () => void;
}

export function CashSection({
    isDriftLoading,
    driftAvailableCollateral,
    driftUtilizedCollateral,
    driftUnrealizedProfit,
    formatUsd,
    getProfitColor,
    getProfitPrefix,
    onPress,
}: CashSectionProps) {
    // Show shimmer when truly loading
    if (isDriftLoading && driftAvailableCollateral === 0 && driftUtilizedCollateral === 0) {
        return <PerpsCashShimmer />;
    }

    // Return null to completely hide the component
    return null;
}

// Styles removed since component now returns null 