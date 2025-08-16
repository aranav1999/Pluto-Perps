import { useEffect, useState, useCallback } from 'react';
import { 
    PriceHistoryItem, 
    Timeframe,
    TokenDetailData,
    TokenMarketData, 
    TokenMetadata, 
    TokenOverview, 
    TokenSecurity, 
    TokenTradeData 
} from '../types/tokenDetails.types';
import {
    fetchMarketData,
    fetchPriceHistory,
    fetchTokenMetadata as fetchTokenDetailMetadata,
    fetchTokenOverview,
    fetchTokenSecurity,
    fetchTradeData
} from '../services/tokenDetailsService';
import { getTokenRiskReport, TokenRiskReport } from '@/shared/services/rugCheckService';
import { useTokenDetailsWebSocket } from '@/shared/hooks/useTokenDetailsWebSocket';

interface UseTokenDetailsProps {
    tokenAddress: string;
    visible: boolean;
    tokenSymbol?: string;
}

interface UseTokenDetailsReturn extends TokenDetailData {
    handleTimeframeChange: (timeframe: Timeframe) => void;
    getTimestamps: () => number[];
    riskReport: TokenRiskReport | null;
    // Real-time WebSocket data
    realtimeData: {
        dailyVolume?: number;
        authorities?: {
            freeze: string | null;
            mint: string | null;
            delegate: string | null;
        };
        tags?: string[];
        mintedAt?: number | null;
        extensions?: Record<string, any>;
        isLive: boolean;
        lastUpdate: number | null;
        // Additional real-time fields
        currentPrice?: number;
        liquidity?: number;
        marketCap?: number;
        fdv?: number;
        holderCount?: number;
        volume24h?: {
            total: number;
            buy: number;
            sell: number;
        };
        priceChange24h?: number;
    } | null;
    // Debug utilities
    refreshWebSocketData: () => void;
    wsConnectionStatus: string;
    wsLastUpdate: number | null;
}

export function useTokenDetails({ tokenAddress, visible, tokenSymbol }: UseTokenDetailsProps): UseTokenDetailsReturn {
    const [priceHistory, setPriceHistory] = useState<PriceHistoryItem[]>([]);
    const [metadata, setMetadata] = useState<TokenMetadata | null>(null);
    const [tokenOverview, setTokenOverview] = useState<TokenOverview | null>(null);
    const [tokenSecurity, setTokenSecurity] = useState<TokenSecurity | null>(null);
    const [marketData, setMarketData] = useState<TokenMarketData | null>(null);
    const [tradeData, setTradeData] = useState<TokenTradeData | null>(null);
    const [riskReport, setRiskReport] = useState<TokenRiskReport | null>(null);
    const [loading, setLoading] = useState(true);
    const [selectedTimeframe, setSelectedTimeframe] = useState<Timeframe>('1D');

    // Real-time WebSocket data integration (only when visible)
    const { tokenData: wsTokenData, isConnected: isLive, lastUpdate } = useTokenDetailsWebSocket({
        tokenAddress,
        enabled: visible, // Only connect when token details are visible
        expectedSymbol: tokenSymbol,
    });

    const fetchTokenData = useCallback(async () => {
        if (!tokenAddress) return;
        
        setLoading(true);
        try {
            await Promise.all([
                fetchTokenDetailMetadata(tokenAddress).then(setMetadata),
                fetchTokenOverview(tokenAddress).then(setTokenOverview),
                fetchTokenSecurity(tokenAddress).then(setTokenSecurity),
                fetchMarketData(tokenAddress).then(setMarketData),
                fetchTradeData(tokenAddress).then(setTradeData),
                getTokenRiskReport(tokenAddress, true).then(setRiskReport).catch(() => setRiskReport(null))
            ]);
        } catch (error) {
            console.error('Error fetching token data:', error);
        } finally {
            setLoading(false);
        }
    }, [tokenAddress]);

    const fetchTokenPriceHistory = useCallback(async (timeframe: Timeframe) => {
        if (!tokenAddress) return;
        
        setLoading(true);
        setPriceHistory([]); // Clear previous data
        
        try {
            const data = await fetchPriceHistory(tokenAddress, timeframe);
            setPriceHistory(data);
        } catch (error) {
            console.error('Error fetching token price history:', error);
        } finally {
            setLoading(false);
        }
    }, [tokenAddress]);

    const handleTimeframeChange = useCallback((timeframe: Timeframe) => {
        setSelectedTimeframe(timeframe);
        fetchTokenPriceHistory(timeframe);
    }, [fetchTokenPriceHistory]);

    const getTimestamps = useCallback(() => {
        return priceHistory.map(item => item.unixTime * 1000);
    }, [priceHistory]);

    // Compute real-time data object
    const realtimeData = wsTokenData ? {
        dailyVolume: wsTokenData.stats24h ? (wsTokenData.stats24h.buyVolume + wsTokenData.stats24h.sellVolume) : undefined,
        authorities: {
            // Fix authority logic: if disabled = true, then authority is null (renounced)
            freeze: wsTokenData.audit?.freezeAuthorityDisabled ? null : 'Active', 
            mint: wsTokenData.audit?.mintAuthorityDisabled ? null : 'Active',
            delegate: null, // Not available in current data structure
        },
        tags: wsTokenData.tags,
        mintedAt: null, // Creation time not available in current WebSocket data
        extensions: wsTokenData.audit || {},
        isLive,
        lastUpdate,
        // Additional real-time fields
        currentPrice: wsTokenData.usdPrice,
        liquidity: wsTokenData.liquidity,
        marketCap: wsTokenData.mcap,
        fdv: wsTokenData.fdv,
        holderCount: wsTokenData.holderCount,
        volume24h: wsTokenData.stats24h ? {
            total: wsTokenData.stats24h.buyVolume + wsTokenData.stats24h.sellVolume,
            buy: wsTokenData.stats24h.buyVolume,
            sell: wsTokenData.stats24h.sellVolume,
        } : undefined,
        priceChange24h: wsTokenData.stats24h?.priceChange,
    } : null;

    // Load data when component becomes visible
    useEffect(() => {
        if (visible && tokenAddress) {
            fetchTokenData();
            handleTimeframeChange('1D');
        }
    }, [visible, tokenAddress, fetchTokenData, handleTimeframeChange]);

    // Log WebSocket data updates for debugging
    useEffect(() => {
        if (wsTokenData) {
            console.log('🔄 useTokenDetails: WebSocket data updated:', {
                symbol: wsTokenData.symbol,
                price: wsTokenData.usdPrice,
                volume24h: wsTokenData.stats24h ? wsTokenData.stats24h.buyVolume + wsTokenData.stats24h.sellVolume : 0,
                marketCap: wsTokenData.mcap,
                liquidity: wsTokenData.liquidity,
                holderCount: wsTokenData.holderCount,
                authorities: wsTokenData.audit,
                lastUpdate
            });
        }
    }, [wsTokenData, lastUpdate]);

    // Force refresh WebSocket connection (for debugging)
    const refreshWebSocketData = useCallback(() => {
        if (tokenAddress && typeof window !== 'undefined') {
            console.log('🔄 Force refreshing WebSocket data for:', tokenAddress);
            // Access the global service for debugging
            const service = (window as any).tokenDetailsWebSocketService;
            if (service) {
                service.debugRefreshToken(tokenAddress);
            }
        }
    }, [tokenAddress]);

    return {
        priceHistory,
        metadata,
        tokenOverview,
        tokenSecurity,
        marketData,
        tradeData,
        loading,
        selectedTimeframe,
        handleTimeframeChange,
        getTimestamps,
        riskReport,
        realtimeData,
        // Debug utilities
        refreshWebSocketData,
        wsConnectionStatus: isLive ? 'connected' : 'disconnected',
        wsLastUpdate: lastUpdate
    };
} 