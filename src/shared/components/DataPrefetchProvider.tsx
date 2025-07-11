import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { dataPrefetchService, PrefetchedData } from '@/shared/services/dataPrefetchService';

interface DataPrefetchContextType {
    prefetchedData: PrefetchedData;
    isDataReady: boolean;
    isPrefetching: boolean;
}

const DataPrefetchContext = createContext<DataPrefetchContextType | undefined>(undefined);

export function useDataPrefetch() {
    const context = useContext(DataPrefetchContext);
    if (context === undefined) {
        throw new Error('useDataPrefetch must be used within a DataPrefetchProvider');
    }
    return context;
}

interface DataPrefetchProviderProps {
    children: ReactNode;
}

export function DataPrefetchProvider({ children }: DataPrefetchProviderProps) {
    const [prefetchedData, setPrefetchedData] = useState<PrefetchedData>({ isReady: false });
    const [isPrefetching, setIsPrefetching] = useState(false);

    const walletAddress = useAppSelector((state) => state.auth.address);
    const isLoggedIn = useAppSelector((state) => state.auth.isLoggedIn);

    // Monitor prefetched data changes
    useEffect(() => {
        const checkDataStatus = () => {
            const currentData = dataPrefetchService.getPrefetchedData();
            setPrefetchedData(currentData);
        };

        // Initial check
        checkDataStatus();

        // Poll for updates every 500ms during prefetching
        const interval = setInterval(checkDataStatus, 500);

        // Stop polling when data is ready or user logs out
        if (prefetchedData.isReady || !isLoggedIn) {
            clearInterval(interval);
        }

        return () => clearInterval(interval);
    }, [prefetchedData.isReady, isLoggedIn]);

    // Start prefetching when user logs in
    useEffect(() => {
        if (isLoggedIn && walletAddress && !prefetchedData.isReady) {
            setIsPrefetching(true);
            dataPrefetchService.startPrefetch(walletAddress)
                .finally(() => {
                    setIsPrefetching(false);
                });
        } else if (!isLoggedIn) {
            // Clear prefetched data when user logs out
            dataPrefetchService.clearPrefetchedData();
            setPrefetchedData({ isReady: false });
            setIsPrefetching(false);
        }
    }, [isLoggedIn, walletAddress, prefetchedData.isReady]);

    const contextValue: DataPrefetchContextType = {
        prefetchedData,
        isDataReady: prefetchedData.isReady,
        isPrefetching,
    };

    return (
        <DataPrefetchContext.Provider value={contextValue}>
            {children}
        </DataPrefetchContext.Provider>
    );
}