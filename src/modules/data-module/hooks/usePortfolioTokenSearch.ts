import { useState, useEffect, useCallback, useMemo } from 'react';
import { TokenInfo } from '../types/tokenTypes';

// Convert BirdeyeToken to TokenInfo format
interface BirdeyeToken {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI?: string;
  balance: string;
  balanceInUSD: number;
  priceInUSD: number;
  change24h?: number;
  change24hPercent?: number;
}

interface UsePortfolioTokenSearchResult {
  tokens: TokenInfo[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  loadMore: () => void;
  refresh: () => void;
  isRefreshing: boolean;
}

/**
 * Hook for searching tokens within the user's cached portfolio
 * This replaces global token search with portfolio-only search
 */
export function usePortfolioTokenSearch(
  portfolioTokens: BirdeyeToken[] = [],
  initialQuery: string = '', 
  debounceMs: number = 300
): UsePortfolioTokenSearchResult {
  const [searchQuery, setSearchQuery] = useState<string>(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState<string>(initialQuery);
  const [loading, setLoading] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  
  // Setup debounce mechanism for search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, debounceMs);
    
    return () => {
      clearTimeout(handler);
    };
  }, [searchQuery, debounceMs]);

  // Convert BirdeyeToken to TokenInfo format
  const convertToTokenInfo = useCallback((birdeyeToken: BirdeyeToken): TokenInfo => {
    return {
      address: birdeyeToken.address,
      symbol: birdeyeToken.symbol,
      name: birdeyeToken.name,
      decimals: birdeyeToken.decimals,
      logoURI: birdeyeToken.logoURI || `https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/${birdeyeToken.address}/logo.png`,
      price: birdeyeToken.priceInUSD,
      priceChange24h: birdeyeToken.change24hPercent,
      // Additional portfolio-specific data could be added here
      marketCap: 0, // Not available in portfolio data
      volume24h: 0, // Not available in portfolio data
      liquidity: 0, // Not available in portfolio data
    };
  }, []);

  // Filter and search portfolio tokens locally
  const filteredTokens = useMemo(() => {
    if (!portfolioTokens || portfolioTokens.length === 0) {
      return [];
    }

    // Convert all portfolio tokens to TokenInfo format
    const convertedTokens = portfolioTokens.map(convertToTokenInfo);

    // If no search query, return all tokens with SOL pinned at top, rest sorted by balance USD value
    if (!debouncedQuery.trim()) {
      return convertedTokens.sort((a, b) => {
        const aToken = portfolioTokens.find(t => t.address === a.address);
        const bToken = portfolioTokens.find(t => t.address === b.address);
        
        // Pin SOL at the top
        const aIsSOL = a.symbol === 'SOL' || a.address === 'So11111111111111111111111111111111111111112';
        const bIsSOL = b.symbol === 'SOL' || b.address === 'So11111111111111111111111111111111111111112';
        
        if (aIsSOL && !bIsSOL) return -1;
        if (!aIsSOL && bIsSOL) return 1;
        
        // For non-SOL tokens, sort by balance USD value (highest to lowest)
        return (bToken?.balanceInUSD || 0) - (aToken?.balanceInUSD || 0);
      });
    }

    // Filter tokens based on search query
    const query = debouncedQuery.toLowerCase().trim();
    
    return convertedTokens.filter(token => 
      token.symbol.toLowerCase().includes(query) ||
      token.name.toLowerCase().includes(query) ||
      token.address.toLowerCase().includes(query)
    ).sort((a, b) => {
      const aToken = portfolioTokens.find(t => t.address === a.address);
      const bToken = portfolioTokens.find(t => t.address === b.address);
      
      // Always pin SOL at the top, even in search results
      const aIsSOL = a.symbol === 'SOL' || a.address === 'So11111111111111111111111111111111111111112';
      const bIsSOL = b.symbol === 'SOL' || b.address === 'So11111111111111111111111111111111111111112';
      
      if (aIsSOL && !bIsSOL) return -1;
      if (!aIsSOL && bIsSOL) return 1;
      
      // For non-SOL tokens, prioritize exact symbol matches
      const aSymbolMatch = a.symbol.toLowerCase() === query;
      const bSymbolMatch = b.symbol.toLowerCase() === query;
      
      if (aSymbolMatch && !bSymbolMatch) return -1;
      if (!aSymbolMatch && bSymbolMatch) return 1;
      
      // Then prioritize symbol starts with query
      const aSymbolStarts = a.symbol.toLowerCase().startsWith(query);
      const bSymbolStarts = b.symbol.toLowerCase().startsWith(query);
      
      if (aSymbolStarts && !bSymbolStarts) return -1;
      if (!aSymbolStarts && bSymbolStarts) return 1;
      
      // Finally sort by balance USD value (highest to lowest)
      return (bToken?.balanceInUSD || 0) - (aToken?.balanceInUSD || 0);
    });
  }, [portfolioTokens, debouncedQuery, convertToTokenInfo]);

  // Simulate loading state briefly when search query changes
  useEffect(() => {
    if (debouncedQuery !== searchQuery) {
      setLoading(true);
      const timer = setTimeout(() => {
        setLoading(false);
      }, 100); // Very brief loading state for smooth UX
      
      return () => clearTimeout(timer);
    }
  }, [debouncedQuery, searchQuery]);

  // Load more function - not needed for portfolio search but kept for API compatibility
  const loadMore = useCallback(() => {
    // No-op for portfolio search since all tokens are already loaded
  }, []);

  // Refresh function - not needed for portfolio search but kept for API compatibility  
  const refresh = useCallback(() => {
    setIsRefreshing(true);
    // Simulate brief refresh state
    setTimeout(() => {
      setIsRefreshing(false);
    }, 200);
  }, []);

  // Memoize setSearchQuery to prevent unnecessary re-renders
  const memoizedSetSearchQuery = useCallback((query: string) => {
    setSearchQuery(query);
  }, []);

  return useMemo(() => ({
    tokens: filteredTokens,
    loading,
    error: null, // No errors possible with local search
    searchQuery,
    setSearchQuery: memoizedSetSearchQuery,
    loadMore,
    refresh,
    isRefreshing
  }), [filteredTokens, loading, searchQuery, memoizedSetSearchQuery, loadMore, refresh, isRefreshing]);
} 