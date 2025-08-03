import { BN } from '@drift-labs/sdk';

/**
 * Smart Liquidation Service - Intelligent liquidation price calculation with UX optimizations
 * 
 * Features:
 * - Intelligent edge case handling for low leverage (1.1x-2x)
 * - Progressive loading with estimates and precise calculations
 * - Smart caching to reduce API calls
 * - Risk-based categorization and color coding
 * - Graceful fallbacks for error scenarios
 */

export type LiquidationRiskLevel = 'extremely-safe' | 'safe' | 'moderate' | 'risky' | 'critical';

export interface LiquidationDisplayState {
  state: 'skeleton' | 'estimating' | 'calculating' | 'complete' | 'error' | 'unavailable';
  displayText: string;
  numericValue: number | null;
  riskLevel: LiquidationRiskLevel;
  color: string;
  isAnimating: boolean;
  confidence: 'low' | 'medium' | 'high'; // How confident we are in the calculation
}

export interface LiquidationParams {
  marketIndex: number;
  leverage: number;
  orderAmount: number;
  currentPrice: number;
  isLong: boolean;
  selectedMarketSymbol: string;
  hasExistingPosition: boolean;
}

export interface LiquidationCacheEntry {
  result: LiquidationDisplayState;
  timestamp: number;
  params: LiquidationParams;
}

class SmartLiquidationService {
  private cache = new Map<string, LiquidationCacheEntry>();
  private readonly CACHE_DURATION = 30 * 1000; // 30 seconds cache
  private readonly LEVERAGE_THRESHOLDS = {
    EXTREMELY_SAFE: 1.5, // Below this, liquidation is virtually impossible
    SIMPLE_CALC: 2.0,    // Use simple approximation
    FULL_CALC: 2.0       // Use full DriftService calculation
  };

  private readonly RISK_COLORS = {
    'extremely-safe': '#22C55E', // Green
    'safe': '#34C759',           // Bright Green  
    'moderate': '#F59E0B',       // Amber
    'risky': '#EF4444',          // Red
    'critical': '#DC2626'        // Dark Red
  };

  /**
   * Main method to get liquidation display state with intelligent UX
   */
  async getSmartLiquidationDisplay(
    params: LiquidationParams,
    driftService?: any
  ): Promise<LiquidationDisplayState> {
    console.log('🎯 SmartLiquidationService: Getting smart liquidation display', {
      leverage: params.leverage,
      hasExistingPosition: params.hasExistingPosition,
      marketSymbol: params.selectedMarketSymbol
    });

    // Check cache first
    const cacheKey = this.generateCacheKey(params);
    const cached = this.getCachedResult(cacheKey);
    if (cached) {
      console.log('✅ SmartLiquidationService: Returning cached result');
      return cached;
    }

    // Handle different leverage scenarios intelligently
    if (params.leverage <= this.LEVERAGE_THRESHOLDS.EXTREMELY_SAFE) {
      return this.handleExtremelySafeLeverage(params);
    }

    if (params.leverage <= this.LEVERAGE_THRESHOLDS.SIMPLE_CALC) {
      return this.handleSimpleCalculation(params);
    }

    // For higher leverage, use full calculation with DriftService
    return this.handleFullCalculation(params, driftService);
  }

  /**
   * Handle extremely low leverage (1.1x - 1.5x) - virtually no liquidation risk
   */
  private handleExtremelySafeLeverage(params: LiquidationParams): LiquidationDisplayState {
    console.log('🛡️ SmartLiquidationService: Handling extremely safe leverage', params.leverage);
    
    const result: LiquidationDisplayState = {
      state: 'complete',
      displayText: 'Extremely Safe',
      numericValue: null, // No specific price needed
      riskLevel: 'extremely-safe',
      color: this.RISK_COLORS['extremely-safe'],
      isAnimating: false,
      confidence: 'high'
    };

    this.cacheResult(this.generateCacheKey(params), result, params);
    return result;
  }

  /**
   * Handle simple calculation for moderate leverage (1.5x - 2x)
   */
  private handleSimpleCalculation(params: LiquidationParams): LiquidationDisplayState {
    console.log('📊 SmartLiquidationService: Handling simple calculation', params.leverage);

    try {
      // Simple mathematical approximation
      const { currentPrice, leverage, isLong } = params;
      const marginRatio = 1 / leverage; // Approximate margin requirement
      const safetyBuffer = 0.05; // 5% safety buffer
      
      let approximateLiquidationPrice: number;
      if (isLong) {
        // For long positions, liquidation price is below entry price
        approximateLiquidationPrice = currentPrice * (1 - marginRatio + safetyBuffer);
      } else {
        // For short positions, liquidation price is above entry price  
        approximateLiquidationPrice = currentPrice * (1 + marginRatio - safetyBuffer);
      }

      const riskLevel = this.calculateRiskLevel(currentPrice, approximateLiquidationPrice, isLong);
      
      const result: LiquidationDisplayState = {
        state: 'complete',
        displayText: `~$${approximateLiquidationPrice.toFixed(3)}`,
        numericValue: approximateLiquidationPrice,
        riskLevel,
        color: this.RISK_COLORS[riskLevel],
        isAnimating: false,
        confidence: 'medium'
      };

      this.cacheResult(this.generateCacheKey(params), result, params);
      return result;
    } catch (error) {
      console.warn('⚠️ SmartLiquidationService: Simple calculation failed', error);
      return this.handleCalculationError(params);
    }
  }

  /**
   * Handle full calculation using DriftService for higher leverage
   */
  private async handleFullCalculation(
    params: LiquidationParams,
    driftService?: any
  ): Promise<LiquidationDisplayState> {
    console.log('🔬 SmartLiquidationService: Handling full calculation', params.leverage);

    if (!driftService) {
      console.warn('⚠️ SmartLiquidationService: DriftService not available');
      return this.handleCalculationError(params);
    }

    try {
      let liquidationPrice: number | null = null;

      if (params.hasExistingPosition) {
        // Get real liquidation price for existing position
        liquidationPrice = await driftService.getLiquidationPrice(params.marketIndex);
      } else {
        // Calculate estimated liquidation price for new position
        const notionalValue = params.orderAmount * params.leverage;
        const baseAssetAmount = notionalValue / params.currentPrice;
        const baseAssetAmountChange = params.isLong ? baseAssetAmount : -baseAssetAmount;
        
        liquidationPrice = await driftService.getEstimatedLiquidationPriceForNewPosition(
          params.marketIndex,
          baseAssetAmountChange,
          params.currentPrice
        );
      }

      if (liquidationPrice && liquidationPrice > 0 && isFinite(liquidationPrice)) {
        const riskLevel = this.calculateRiskLevel(params.currentPrice, liquidationPrice, params.isLong);
        
        const result: LiquidationDisplayState = {
          state: 'complete',
          displayText: `$${liquidationPrice.toFixed(4)}`,
          numericValue: liquidationPrice,
          riskLevel,
          color: this.RISK_COLORS[riskLevel],
          isAnimating: false,
          confidence: 'high'
        };

        this.cacheResult(this.generateCacheKey(params), result, params);
        return result;
      } else {
        console.warn('⚠️ SmartLiquidationService: Invalid liquidation price from DriftService');
        return this.handleCalculationError(params);
      }
    } catch (error) {
      console.error('❌ SmartLiquidationService: Full calculation failed', error);
      return this.handleCalculationError(params);
    }
  }

  /**
   * Calculate risk level based on distance to liquidation
   */
  private calculateRiskLevel(
    currentPrice: number, 
    liquidationPrice: number, 
    isLong: boolean
  ): LiquidationRiskLevel {
    const distance = Math.abs(currentPrice - liquidationPrice) / currentPrice;
    
    // For long positions, risk increases as current price approaches liquidation price (below)
    // For short positions, risk increases as current price approaches liquidation price (above)
    const directionFactor = isLong 
      ? (currentPrice > liquidationPrice ? 1 : -1) 
      : (currentPrice < liquidationPrice ? 1 : -1);
    
    const normalizedDistance = distance * directionFactor;

    if (normalizedDistance < 0) {
      return 'critical'; // Already past liquidation (shouldn't happen but safety check)
    } else if (normalizedDistance < 0.05) { // Within 5%
      return 'critical';
    } else if (normalizedDistance < 0.15) { // Within 15%
      return 'risky';
    } else if (normalizedDistance < 0.3) { // Within 30%
      return 'moderate';
    } else if (normalizedDistance < 0.5) { // Within 50%
      return 'safe';
    } else {
      return 'extremely-safe';
    }
  }

  /**
   * Handle calculation errors gracefully
   */
  private handleCalculationError(params: LiquidationParams): LiquidationDisplayState {
    // Provide a fallback based on leverage level
    if (params.leverage <= 2.0) {
      return {
        state: 'complete',
        displayText: 'Very Safe',
        numericValue: null,
        riskLevel: 'safe',
        color: this.RISK_COLORS['safe'],
        isAnimating: false,
        confidence: 'low'
      };
    } else {
      return {
        state: 'unavailable',
        displayText: 'Unavailable',
        numericValue: null,
        riskLevel: 'moderate',
        color: this.RISK_COLORS['moderate'],
        isAnimating: false,
        confidence: 'low'
      };
    }
  }

  /**
   * Generate cache key for liquidation parameters
   */
  private generateCacheKey(params: LiquidationParams): string {
    return `${params.marketIndex}-${params.leverage}-${params.orderAmount}-${params.isLong}-${params.hasExistingPosition}`;
  }

  /**
   * Get cached result if still valid
   */
  private getCachedResult(cacheKey: string): LiquidationDisplayState | null {
    const cached = this.cache.get(cacheKey);
    if (!cached) return null;

    const isExpired = Date.now() - cached.timestamp > this.CACHE_DURATION;
    if (isExpired) {
      this.cache.delete(cacheKey);
      return null;
    }

    return cached.result;
  }

  /**
   * Cache calculation result
   */
  private cacheResult(
    cacheKey: string, 
    result: LiquidationDisplayState, 
    params: LiquidationParams
  ): void {
    this.cache.set(cacheKey, {
      result,
      timestamp: Date.now(),
      params
    });

    // Clean old cache entries periodically
    if (this.cache.size > 50) {
      this.cleanOldCacheEntries();
    }
  }

  /**
   * Clean expired cache entries
   */
  private cleanOldCacheEntries(): void {
    const now = Date.now();
    const keysToDelete: string[] = [];
    
    this.cache.forEach((entry, key) => {
      if (now - entry.timestamp > this.CACHE_DURATION) {
        keysToDelete.push(key);
      }
    });
    
    keysToDelete.forEach(key => this.cache.delete(key));
  }

  /**
   * Get progressive loading state for immediate UX feedback
   */
  getProgressiveLoadingState(params: LiquidationParams): LiquidationDisplayState {
    if (params.leverage <= this.LEVERAGE_THRESHOLDS.EXTREMELY_SAFE) {
      return {
        state: 'skeleton',
        displayText: 'Extremely Safe',
        numericValue: null,
        riskLevel: 'extremely-safe',
        color: this.RISK_COLORS['extremely-safe'],
        isAnimating: true,
        confidence: 'high'
      };
    }

    return {
      state: 'estimating',
      displayText: 'Estimating...',
      numericValue: null,
      riskLevel: 'safe',
      color: this.RISK_COLORS['safe'],
      isAnimating: true,
      confidence: 'low'
    };
  }

  /**
   * Clear all cached results (useful for testing or forced refresh)
   */
  clearCache(): void {
    this.cache.clear();
  }
}

// Export singleton instance
export const smartLiquidationService = new SmartLiquidationService();
export default smartLiquidationService; 