import { usePostHog } from 'posthog-react-native';

/**
 * PostHog Analytics Service for Pluto Wallet
 * 
 * Tracks comprehensive user events for:
 * - Authentication flows (login, logout, wallet connections)
 * - Swap operations (quotes, executions, successes, failures)
 * - User interactions and session data
 * - Screen navigation and user journey
 */

// Types for event properties
export interface UserProperties {
  wallet_address?: string;
  provider?: 'privy' | 'mwa';
  username?: string;
  login_method?: 'google' | 'apple' | 'email' | 'mwa';
}

export interface SwapEventProperties {
  input_token_symbol?: string;
  input_token_address?: string;
  output_token_symbol?: string;
  output_token_address?: string;
  input_amount?: string;
  output_amount?: string;
  swap_provider?: string;
  swap_type?: 'aggregator' | 'rfq' | 'okx';
  price_impact?: string;
  network_fee?: string;
  slippage_bps?: number;
  route_plan?: any;
  transaction_signature?: string;
  error_message?: string;
  swap_duration_ms?: number;
  request_id?: string;
  // Enhanced error tracking properties
  error_code?: number;
  error_category?: 'retryable' | 'non_retryable' | 'recoverable' | 'fatal';
  retry_attempt?: number;
  total_attempts?: number;
}

export interface AuthEventProperties {
  provider?: 'privy' | 'mwa';
  login_method?: 'google' | 'apple' | 'email' | 'mwa';
  wallet_address?: string;
  success?: boolean;
  error_message?: string;
  duration_ms?: number;
}

export interface ScreenEventProperties {
  screen_name?: string;
  previous_screen?: string;
  session_duration?: number;
  user_wallet?: string;
}

// ============================================================================
// PERPS-SPECIFIC EVENT PROPERTIES
// ============================================================================

export interface PerpsTradeActionProperties {
  action: 'position_opened' | 'position_closed' | 'deposit' | 'withdraw';
  market_symbol: string;
  market_index?: number;
  amount_usd: number; // Legacy field - keep for backward compatibility
  leverage?: number;
  direction?: 'LONG' | 'SHORT';
  success: boolean;
  execution_time_ms: number;
  
  // ✅ NEW: Enhanced Volume Metrics (PRIORITY 1)
  base_volume_usd: number;        // Actual money invested (collateral)
  leveraged_volume_usd: number;   // Total position size (base_volume * leverage)
  leverage_multiplier: number;    // For easy filtering and analysis
  
  // ✅ NEW: Session Aggregates
  session_total_base_volume?: number;
  session_total_leveraged_volume?: number;
  session_trade_count?: number;
  
  // Context snapshot (not reactive)
  user_portfolio_value?: number;
  positions_count?: number;
  error_type?: 'network' | 'insufficient_funds' | 'market_error' | 'user_error' | 'drift_service' | 'other';
  error_message?: string;
  
  // ✅ NEW: Trading Performance Metrics (PRIORITY 1)
  liquidation_risk_level?: 'safe' | 'moderate' | 'risky' | 'critical';
  liquidation_distance_percentage?: number;
  max_leverage_used?: number;
  position_hold_time_minutes?: number;
  fees_total_usd?: number;
  portfolio_percentage_risked?: number; // This trade's impact on total portfolio
  
  // Trade-specific details
  fees_paid?: number;
  realized_pnl?: number;
  realized_pnl_percentage?: number;
  position_duration_hours?: number; // Keep for backward compatibility
  
  // ✅ NEW: Market & Timing Metrics (PRIORITY 2)
  market_volatility_tier?: 'low' | 'medium' | 'high';
  trade_size_tier?: 'small' | 'medium' | 'large' | 'whale';
  hour_of_day?: number;
  day_of_week?: string;
  trade_frequency_score?: number; // Trades per hour/day
  
  // ✅ NEW: User Behavior Metrics (PRIORITY 2)
  using_stop_loss?: boolean;
  using_take_profit?: boolean;
  trade_automation_level?: 'manual' | 'semi_auto' | 'full_auto';
  user_experience_tier?: 'beginner' | 'intermediate' | 'advanced';
  consecutive_wins?: number;
  consecutive_losses?: number;
  
  // ✅ NEW: Technical Performance Metrics (PRIORITY 3)
  order_fill_time_ms?: number;
  price_slippage_percentage?: number;
  network_latency_ms?: number;
  retry_count?: number;
  optimistic_update_used?: boolean;
}

export interface PerpsMilestoneProperties {
  milestone_type: 'first_trade' | 'profit_threshold' | 'loss_threshold' | 'high_leverage' | 'large_position';
  milestone_value: number;
  session_duration_minutes: number;
  trades_count: number;
  portfolio_value?: number;
  achievement_description?: string;
}

export interface PerpsErrorProperties {
  error_type: 'trade_failed' | 'network_error' | 'drift_service_error' | 'calculation_error' | 'ui_freeze';
  error_context: string;
  error_message?: string;
  recovery_attempted: boolean;
  recovery_successful?: boolean;
  user_impact: 'blocking' | 'non_blocking';
  
  // Technical context
  retry_attempts?: number;
  operation_type?: string;
  market_symbol?: string;
  user_state?: {
    has_positions: boolean;
    has_pending_orders: boolean;
    wallet_connected: boolean;
  };
}

export interface PerpsScreenInteractionProperties {
  action: 'screen_entered' | 'screen_exited' | 'feature_opened' | 'feature_closed';
  feature?: 'leverage_drawer' | 'orders_modal' | 'deposit_modal' | 'withdraw_modal' | 'market_selector' | 'chart_analysis';
  duration_seconds?: number;
  
  // Context
  user_has_positions?: boolean;
  user_has_orders?: boolean;
  portfolio_value?: number;
  trigger?: 'user_initiated' | 'system_prompted' | 'navigation';
}

// PostHog Analytics Service Class
export class AnalyticsService {
  private posthog: any;
  private sessionStartTime: number;
  private currentScreen: string | null = null;

  constructor(posthogInstance: any) {
    this.posthog = posthogInstance;
    this.sessionStartTime = Date.now();
  }

  // ============================================================================
  // USER IDENTIFICATION & PROPERTIES
  // ============================================================================

  /**
   * Identify user with wallet address as user ID
   */
  identifyUser(walletAddress: string, properties: UserProperties = {}) {
    try {
      console.log('[Analytics] Identifying user:', walletAddress);
      this.posthog?.identify(walletAddress, {
        wallet_address: walletAddress,
        ...properties,
        last_seen: new Date().toISOString(),
      });
    } catch (error) {
      console.error('[Analytics] Error identifying user:', error);
    }
  }

  /**
   * Set user properties
   */
  setUserProperties(properties: UserProperties) {
    try {
      this.posthog?.setPersonProperties(properties);
    } catch (error) {
      console.error('[Analytics] Error setting user properties:', error);
    }
  }

  /**
   * Reset user identification (on logout)
   */
  resetUser() {
    try {
      console.log('[Analytics] Resetting user identification');
      this.posthog?.reset();
    } catch (error) {
      console.error('[Analytics] Error resetting user:', error);
    }
  }

  // ============================================================================
  // AUTHENTICATION EVENTS
  // ============================================================================

  /**
   * Track login attempt started
   */
  trackLoginStarted(properties: AuthEventProperties) {
    this.trackEvent('auth_login_started', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track successful login
   */
  trackLoginSuccess(properties: AuthEventProperties) {
    this.trackEvent('auth_login_success', {
      ...properties,
      success: true,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track login failure
   */
  trackLoginFailure(properties: AuthEventProperties) {
    this.trackEvent('auth_login_failure', {
      ...properties,
      success: false,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track login cancellation
   */
  trackLoginCancelled(properties: AuthEventProperties) {
    this.trackEvent('auth_login_cancelled', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track logout
   */
  trackLogout(properties: AuthEventProperties) {
    this.trackEvent('auth_logout', {
      ...properties,
      session_duration_ms: Date.now() - this.sessionStartTime,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track wallet connection
   */
  trackWalletConnected(properties: AuthEventProperties) {
    this.trackEvent('wallet_connected', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  // ============================================================================
  // SWAP EVENTS
  // ============================================================================

  /**
   * Track swap screen opened
   */
  trackSwapScreenOpened(properties: ScreenEventProperties = {}) {
    this.trackEvent('swap_screen_opened', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track token selection
   */
  trackTokenSelected(tokenType: 'input' | 'output', tokenSymbol: string, tokenAddress: string, userWallet?: string) {
    this.trackEvent('swap_token_selected', {
      token_type: tokenType,
      token_symbol: tokenSymbol,
      token_address: tokenAddress,
      user_wallet: userWallet,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track amount input
   */
  trackAmountEntered(amount: string, tokenSymbol: string, inputMethod: 'keypad' | 'percentage' | 'max', userWallet?: string) {
    this.trackEvent('swap_amount_entered', {
      amount,
      token_symbol: tokenSymbol,
      input_method: inputMethod,
      user_wallet: userWallet,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track quote request
   */
  trackQuoteRequested(properties: SwapEventProperties) {
    this.trackEvent('swap_quote_requested', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track quote received
   */
  trackQuoteReceived(properties: SwapEventProperties) {
    this.trackEvent('swap_quote_received', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track quote failure
   */
  trackQuoteFailure(properties: SwapEventProperties) {
    this.trackEvent('swap_quote_failed', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track swap execution started
   */
  trackSwapStarted(properties: SwapEventProperties) {
    this.trackEvent('swap_execution_started', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track swap transaction signed
   */
  trackSwapSigned(properties: SwapEventProperties) {
    this.trackEvent('swap_transaction_signed', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track successful swap
   */
  trackSwapSuccess(properties: SwapEventProperties) {
    this.trackEvent('swap_success', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track swap failure
   */
  trackSwapFailure(properties: SwapEventProperties) {
    this.trackEvent('swap_failed', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track insufficient balance error
   */
  trackInsufficientBalance(properties: SwapEventProperties) {
    this.trackEvent('swap_insufficient_balance', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track swap tokens flipped
   */
  trackSwapTokensFlipped(properties: SwapEventProperties) {
    this.trackEvent('swap_tokens_flipped', {
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  // ============================================================================
  // SCREEN NAVIGATION EVENTS
  // ============================================================================

  /**
   * Track screen view
   */
  trackScreenView(screenName: string, properties: ScreenEventProperties = {}) {
    const previousScreen = this.currentScreen;
    this.currentScreen = screenName;
    
    this.trackEvent('screen_view', {
      screen_name: screenName,
      previous_screen: previousScreen,
      ...properties,
      timestamp: new Date().toISOString(),
    });

    // Also use PostHog's screen method
    this.posthog?.screen(screenName, properties);
  }

  // ============================================================================
  // USER INTERACTION EVENTS
  // ============================================================================

  /**
   * Track button press
   */
  trackButtonPress(buttonName: string, screenName?: string, properties: any = {}) {
    this.trackEvent('button_pressed', {
      button_name: buttonName,
      screen_name: screenName || this.currentScreen,
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track modal opened
   */
  trackModalOpened(modalName: string, properties: any = {}) {
    this.trackEvent('modal_opened', {
      modal_name: modalName,
      screen_name: this.currentScreen,
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Track modal closed
   */
  trackModalClosed(modalName: string, properties: any = {}) {
    this.trackEvent('modal_closed', {
      modal_name: modalName,
      screen_name: this.currentScreen,
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  // ============================================================================
  // ERROR TRACKING
  // ============================================================================

  /**
   * Track application errors
   */
  trackError(errorName: string, errorMessage: string, errorStack?: string, properties: any = {}) {
    this.trackEvent('app_error', {
      error_name: errorName,
      error_message: errorMessage,
      error_stack: errorStack,
      screen_name: this.currentScreen,
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  // ============================================================================
  // PERFORMANCE TRACKING
  // ============================================================================

  /**
   * Track performance metrics
   */
  trackPerformance(metricName: string, value: number, unit: string = 'ms', properties: any = {}) {
    this.trackEvent('performance_metric', {
      metric_name: metricName,
      metric_value: value,
      metric_unit: unit,
      screen_name: this.currentScreen,
      ...properties,
      timestamp: new Date().toISOString(),
    });
  }

  // ============================================================================
  // PERPS-SPECIFIC EVENT TRACKING
  // ============================================================================

  /**
   * Track perps trade actions (position open/close, deposits, withdraws)
   * ✅ SAFE: Only call from button handlers and async completion callbacks
   */
  trackPerpsTradeAction(properties: PerpsTradeActionProperties) {
    try {
      console.log('[Analytics] Tracking perps trade action:', properties);
      this.posthog?.capture('perps_trade_action', {
        ...properties,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error('[Analytics] Error tracking perps trade action:', error);
    }
  }

  /**
   * Track perps milestone achievements
   * ✅ SAFE: Use with refs to prevent duplicate firing
   */
  trackPerpsMilestone(properties: PerpsMilestoneProperties) {
    try {
      console.log('[Analytics] Tracking perps milestone:', properties);
      this.posthog?.capture('perps_milestone_reached', {
        ...properties,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error('[Analytics] Error tracking perps milestone:', error);
    }
  }

  /**
   * Track perps critical errors
   * ✅ SAFE: Only call from catch blocks and error boundaries
   */
  trackPerpsError(properties: PerpsErrorProperties) {
    try {
      console.log('[Analytics] Tracking perps error:', properties);
      this.posthog?.capture('perps_error_occurred', {
        ...properties,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error('[Analytics] Error tracking perps error:', error);
    }
  }

  /**
   * Track perps screen interactions
   * ✅ SAFE: Use with navigation listeners and modal state changes
   */
  trackPerpsScreenInteraction(properties: PerpsScreenInteractionProperties) {
    try {
      this.posthog?.capture('perps_screen_interaction', {
        ...properties,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error('[Analytics] Error tracking perps screen interaction:', error);
    }
  }

  // ============================================================================
  // ENHANCED PERPS ANALYTICS WITH VOLUME TRACKING
  // ============================================================================

  /**
   * Track enhanced perps trade action with comprehensive volume and performance metrics
   */
  trackEnhancedPerpsTradeAction(properties: PerpsTradeActionProperties) {
    try {
      // Calculate enhanced metrics if not provided
      const enhancedProperties = this.enrichTradeProperties(properties);
      
      console.log('[Analytics] Tracking enhanced perps trade action:', enhancedProperties);
      this.posthog?.capture('perps_trade_action_enhanced', enhancedProperties);
      
      // Also track volume-specific events for easier dashboard creation
      if (properties.action === 'position_opened' || properties.action === 'position_closed') {
        this.trackVolumeMetrics(enhancedProperties);
      }
    } catch (error) {
      console.error('[Analytics] Error tracking enhanced perps trade action:', error);
    }
  }

  /**
   * Track volume metrics separately for easier aggregation in PostHog
   */
  private trackVolumeMetrics(properties: PerpsTradeActionProperties) {
    try {
      this.posthog?.capture('trading_volume_event', {
        base_volume_usd: properties.base_volume_usd,
        leveraged_volume_usd: properties.leveraged_volume_usd,
        leverage_multiplier: properties.leverage_multiplier,
        market_symbol: properties.market_symbol,
        action: properties.action,
        trade_size_tier: properties.trade_size_tier,
        success: properties.success,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error('[Analytics] Error tracking volume metrics:', error);
    }
  }

  /**
   * Enrich trade properties with calculated metrics
   */
  private enrichTradeProperties(properties: PerpsTradeActionProperties): PerpsTradeActionProperties {
    const enriched = { ...properties };
    
    // Calculate timing metrics
    const now = new Date();
    enriched.hour_of_day = now.getHours();
    enriched.day_of_week = now.toLocaleDateString('en-US', { weekday: 'long' });
    
    // Calculate trade size tier based on volume
    enriched.trade_size_tier = this.calculateTradeSizeTier(properties.base_volume_usd);
    
    // Calculate liquidation risk level if liquidation distance is provided
    if (properties.liquidation_distance_percentage !== undefined) {
      enriched.liquidation_risk_level = this.calculateLiquidationRiskLevel(properties.liquidation_distance_percentage);
    }
    
    // Calculate user experience tier based on leverage and position size
    enriched.user_experience_tier = this.calculateUserExperienceTier(
      properties.leverage || 1,
      properties.base_volume_usd,
      properties.using_stop_loss,
      properties.using_take_profit
    );
    
    // Calculate market volatility tier (placeholder - would need real market data)
    enriched.market_volatility_tier = this.calculateMarketVolatilityTier(properties.market_symbol);
    
    return enriched;
  }

  /**
   * Calculate trade size tier based on USD volume
   */
  private calculateTradeSizeTier(baseVolumeUsd: number): 'small' | 'medium' | 'large' | 'whale' {
    if (baseVolumeUsd < 100) return 'small';
    if (baseVolumeUsd < 1000) return 'medium';
    if (baseVolumeUsd < 10000) return 'large';
    return 'whale';
  }

  /**
   * Calculate liquidation risk level based on distance percentage
   */
  private calculateLiquidationRiskLevel(liquidationDistancePercent: number): 'safe' | 'moderate' | 'risky' | 'critical' {
    if (liquidationDistancePercent > 30) return 'safe';
    if (liquidationDistancePercent > 15) return 'moderate';
    if (liquidationDistancePercent > 5) return 'risky';
    return 'critical';
  }

  /**
   * Calculate user experience tier based on trading behavior
   */
  private calculateUserExperienceTier(
    leverage: number,
    baseVolumeUsd: number,
    usingStopLoss?: boolean,
    usingTakeProfit?: boolean
  ): 'beginner' | 'intermediate' | 'advanced' {
    let score = 0;
    
    // Risk management usage
    if (usingStopLoss) score += 2;
    if (usingTakeProfit) score += 2;
    
    // Position sizing
    if (baseVolumeUsd > 500) score += 2;
    if (baseVolumeUsd > 2000) score += 2;
    
    // Leverage usage (moderate leverage shows experience)
    if (leverage > 1 && leverage <= 10) score += 2;
    if (leverage > 10 && leverage <= 20) score += 1;
    if (leverage > 20) score -= 1; // High leverage might indicate inexperience
    
    if (score >= 6) return 'advanced';
    if (score >= 3) return 'intermediate';
    return 'beginner';
  }

  /**
   * Calculate market volatility tier (placeholder - would integrate with real market data)
   */
  private calculateMarketVolatilityTier(marketSymbol: string): 'low' | 'medium' | 'high' {
    // Placeholder logic - in production, this would use real volatility data
    const highVolMarkets = ['DOGE', 'SHIB', 'PEPE'];
    const lowVolMarkets = ['BTC', 'ETH', 'USDC'];
    
    if (highVolMarkets.some(symbol => marketSymbol.includes(symbol))) return 'high';
    if (lowVolMarkets.some(symbol => marketSymbol.includes(symbol))) return 'low';
    return 'medium';
  }

  // ============================================================================
  // GENERIC EVENT TRACKING
  // ============================================================================

  /**
   * Track custom event
   */
  trackEvent(eventName: string, properties: any = {}) {
    try {
      console.log(`[Analytics] Tracking event: ${eventName}`, properties);
      this.posthog?.capture(eventName, properties);
    } catch (error) {
      console.error(`[Analytics] Error tracking event ${eventName}:`, error);
    }
  }

  // ============================================================================
  // SESSION MANAGEMENT
  // ============================================================================

  /**
   * Start new session
   */
  startSession() {
    this.sessionStartTime = Date.now();
    this.trackEvent('session_started', {
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * End session
   */
  endSession() {
    const sessionDuration = Date.now() - this.sessionStartTime;
    this.trackEvent('session_ended', {
      session_duration_ms: sessionDuration,
      timestamp: new Date().toISOString(),
    });
  }

  // ============================================================================
  // FEATURE FLAGS & EXPERIMENTS
  // ============================================================================

  /**
   * Get feature flag value
   */
  getFeatureFlag(flagKey: string): boolean | string | undefined {
    try {
      return this.posthog?.getFeatureFlag(flagKey);
    } catch (error) {
      console.error('[Analytics] Error getting feature flag:', error);
      return undefined;
    }
  }

  /**
   * Check if feature flag is enabled
   */
  isFeatureEnabled(flagKey: string): boolean {
    try {
      return this.posthog?.isFeatureEnabled(flagKey) || false;
    } catch (error) {
      console.error('[Analytics] Error checking feature flag:', error);
      return false;
    }
  }

  // ============================================================================
  // FLUSH & CLEANUP
  // ============================================================================

  /**
   * Flush pending events
   */
  async flush() {
    try {
      await this.posthog?.flush();
    } catch (error) {
      console.error('[Analytics] Error flushing events:', error);
    }
  }
}

// React Hook for using Analytics Service
export const useAnalytics = () => {
  const posthog = usePostHog();
  
  // Create analytics service instance
  const analytics = new AnalyticsService(posthog);
  
  return analytics;
}; 