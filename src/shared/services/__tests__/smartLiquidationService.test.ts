import smartLiquidationService, { LiquidationParams } from '../smartLiquidationService';

describe('SmartLiquidationService', () => {
  beforeEach(() => {
    // Clear cache before each test
    smartLiquidationService.clearCache();
  });

  describe('Edge Case Handling', () => {
    it('should handle extremely low leverage (1.1x) correctly', async () => {
      const params: LiquidationParams = {
        marketIndex: 0,
        leverage: 1.1,
        orderAmount: 100,
        currentPrice: 150,
        isLong: true,
        selectedMarketSymbol: 'SOL',
        hasExistingPosition: false
      };

      const result = await smartLiquidationService.getSmartLiquidationDisplay(params);

      expect(result.state).toBe('complete');
      expect(result.displayText).toBe('Extremely Safe');
      expect(result.riskLevel).toBe('extremely-safe');
      expect(result.numericValue).toBeNull();
      expect(result.confidence).toBe('high');
    });

    it('should handle moderate leverage (2x) with simple calculation', async () => {
      const params: LiquidationParams = {
        marketIndex: 0,
        leverage: 2.0,
        orderAmount: 100,
        currentPrice: 150,
        isLong: true,
        selectedMarketSymbol: 'SOL',
        hasExistingPosition: false
      };

      const result = await smartLiquidationService.getSmartLiquidationDisplay(params);

      expect(result.state).toBe('complete');
      expect(result.displayText).toContain('~$');
      expect(result.numericValue).not.toBeNull();
      expect(result.confidence).toBe('medium');
      expect(result.riskLevel).toBeDefined();
    });

    it('should calculate risk levels correctly for long positions', async () => {
      const params: LiquidationParams = {
        marketIndex: 0,
        leverage: 2.0,
        orderAmount: 100,
        currentPrice: 150,
        isLong: true,
        selectedMarketSymbol: 'SOL',
        hasExistingPosition: false
      };

      const result = await smartLiquidationService.getSmartLiquidationDisplay(params);

      // For 2x leverage long position, liquidation should be around $75
      // which is 50% below current price = extremely safe
      expect(result.riskLevel).toBe('extremely-safe');
    });

    it('should calculate risk levels correctly for short positions', async () => {
      const params: LiquidationParams = {
        marketIndex: 0,
        leverage: 2.0,
        orderAmount: 100,
        currentPrice: 150,
        isLong: false,
        selectedMarketSymbol: 'SOL',
        hasExistingPosition: false
      };

      const result = await smartLiquidationService.getSmartLiquidationDisplay(params);

      // For 2x leverage short position, liquidation should be around $225
      // which is 50% above current price = extremely safe
      expect(result.riskLevel).toBe('extremely-safe');
    });
  });

  describe('Caching Functionality', () => {
    it('should cache results and return cached values', async () => {
      const params: LiquidationParams = {
        marketIndex: 0,
        leverage: 1.1,
        orderAmount: 100,
        currentPrice: 150,
        isLong: true,
        selectedMarketSymbol: 'SOL',
        hasExistingPosition: false
      };

      // First call
      const result1 = await smartLiquidationService.getSmartLiquidationDisplay(params);
      
      // Second call should return cached result
      const result2 = await smartLiquidationService.getSmartLiquidationDisplay(params);

      expect(result1).toEqual(result2);
    });

    it('should invalidate cache after duration', async () => {
      const params: LiquidationParams = {
        marketIndex: 0,
        leverage: 1.1,
        orderAmount: 100,
        currentPrice: 150,
        isLong: true,
        selectedMarketSymbol: 'SOL',
        hasExistingPosition: false
      };

      // Get initial result
      await smartLiquidationService.getSmartLiquidationDisplay(params);

      // Clear cache manually to simulate expiration
      smartLiquidationService.clearCache();

      // Should recalculate
      const result = await smartLiquidationService.getSmartLiquidationDisplay(params);
      expect(result).toBeDefined();
    });
  });

  describe('Progressive Loading States', () => {
    it('should provide immediate progressive loading state', () => {
      const params: LiquidationParams = {
        marketIndex: 0,
        leverage: 1.1,
        orderAmount: 100,
        currentPrice: 150,
        isLong: true,
        selectedMarketSymbol: 'SOL',
        hasExistingPosition: false
      };

      const progressiveState = smartLiquidationService.getProgressiveLoadingState(params);

      expect(progressiveState.state).toBe('skeleton');
      expect(progressiveState.displayText).toBe('Extremely Safe');
      expect(progressiveState.isAnimating).toBe(true);
    });

    it('should provide progressive state for higher leverage', () => {
      const params: LiquidationParams = {
        marketIndex: 0,
        leverage: 5.0,
        orderAmount: 100,
        currentPrice: 150,
        isLong: true,
        selectedMarketSymbol: 'SOL',
        hasExistingPosition: false
      };

      const progressiveState = smartLiquidationService.getProgressiveLoadingState(params);

      expect(progressiveState.state).toBe('estimating');
      expect(progressiveState.displayText).toBe('Estimating...');
      expect(progressiveState.isAnimating).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle missing DriftService gracefully', async () => {
      const params: LiquidationParams = {
        marketIndex: 0,
        leverage: 10.0, // High leverage requiring DriftService
        orderAmount: 100,
        currentPrice: 150,
        isLong: true,
        selectedMarketSymbol: 'SOL',
        hasExistingPosition: false
      };

      const result = await smartLiquidationService.getSmartLiquidationDisplay(params, undefined);

      expect(result.state).toBe('unavailable');
      expect(result.displayText).toBe('Unavailable');
      expect(result.confidence).toBe('low');
    });

    it('should provide fallback for low leverage when calculation fails', async () => {
      const params: LiquidationParams = {
        marketIndex: 0,
        leverage: 1.8, // Low leverage should get fallback
        orderAmount: 100,
        currentPrice: 150,
        isLong: true,
        selectedMarketSymbol: 'SOL',
        hasExistingPosition: false
      };

      // Simulate error by passing invalid DriftService
      const mockDriftService = {
        getLiquidationPrice: () => { throw new Error('Test error'); },
        getEstimatedLiquidationPriceForNewPosition: () => { throw new Error('Test error'); },
        getUser: () => ({ exists: () => true })
      };

      const result = await smartLiquidationService.getSmartLiquidationDisplay(params, mockDriftService);

      expect(result.state).toBe('complete');
      expect(result.displayText).toBe('Very Safe');
      expect(result.riskLevel).toBe('safe');
    });
  });

  describe('Risk Level Calculation', () => {
    const testCases = [
      { currentPrice: 100, liquidationPrice: 99, isLong: true, expected: 'critical' }, // 1% away
      { currentPrice: 100, liquidationPrice: 90, isLong: true, expected: 'risky' }, // 10% away
      { currentPrice: 100, liquidationPrice: 80, isLong: true, expected: 'moderate' }, // 20% away
      { currentPrice: 100, liquidationPrice: 60, isLong: true, expected: 'safe' }, // 40% away
      { currentPrice: 100, liquidationPrice: 40, isLong: true, expected: 'extremely-safe' }, // 60% away
    ];

    testCases.forEach(({ currentPrice, liquidationPrice, isLong, expected }) => {
      it(`should calculate ${expected} risk for ${Math.abs(currentPrice - liquidationPrice)}% distance`, async () => {
        const params: LiquidationParams = {
          marketIndex: 0,
          leverage: 5.0, // Force calculation
          orderAmount: 100,
          currentPrice,
          isLong,
          selectedMarketSymbol: 'SOL',
          hasExistingPosition: false
        };

        // Mock DriftService to return specific liquidation price
        const mockDriftService = {
          getLiquidationPrice: () => Promise.resolve(liquidationPrice),
          getEstimatedLiquidationPriceForNewPosition: () => Promise.resolve(liquidationPrice),
          getUser: () => ({ exists: () => Promise.resolve(true) }),
          getPerpPosition: () => ({ baseAssetAmount: { isZero: () => true } })
        };

        const result = await smartLiquidationService.getSmartLiquidationDisplay(params, mockDriftService);
        expect(result.riskLevel).toBe(expected);
      });
    });
  });
}); 