/**
 * ✅ FIXED: Event-Driven Orders Service
 * 
 * Only fetches TPSL orders when:
 * - TPSL orders are placed/updated/cancelled
 * - App starts with existing positions
 * - Manual refresh requested
 * 
 * NO MORE CONTINUOUS POLLING
 */

import { store } from '@/shared/state/store';
import { fetchTPSLOrders, fetchUserPositions } from '@/shared/state/perpsPositions/reducer';

interface OrdersServiceState {
  walletAddress: string;
  hasTPSLOrders: boolean;
  lastFetch: number;
  failureCount: number;
}

export class OrdersPollingService {
  private static instance: OrdersPollingService;
  private walletStates = new Map<string, OrdersServiceState>();
  private readonly MAX_FAILURES = 3;

  private constructor() {}

  public static getInstance(): OrdersPollingService {
    if (!OrdersPollingService.instance) {
      OrdersPollingService.instance = new OrdersPollingService();
    }
    return OrdersPollingService.instance;
  }

  /**
   * ✅ NEW: Initialize wallet for event-driven orders fetching
   */
  public initializeWallet(walletAddress: string): void {
    if (this.walletStates.has(walletAddress)) {
      return;
    }

    this.walletStates.set(walletAddress, {
      walletAddress,
      hasTPSLOrders: false,
      lastFetch: 0,
      failureCount: 0,
    });

    console.log(`📦 Initialized event-driven orders service for ${walletAddress.substring(0, 8)}...`);
  }

  /**
   * ✅ NEW: Event-driven TPSL orders fetch
   * Only fetches when there's a specific reason
   */
  public async fetchTPSLOrders(
    walletAddress: string, 
    reason: 'startup' | 'tpsl_placed' | 'tpsl_updated' | 'tpsl_cancelled' | 'position_closed' | 'manual' = 'manual',
    forceRefresh: boolean = true
  ): Promise<void> {
    const walletState = this.walletStates.get(walletAddress);
    if (!walletState) {
      console.warn(`⚠️ Wallet ${walletAddress.substring(0, 8)}... not initialized for orders service`);
      return;
    }

    // ✅ CRITICAL OPERATION COORDINATION: Defer TPSL fetching during critical operations
    try {
      const { criticalOperationCoordinator } = require('@/shared/services/criticalOperationCoordinator');
      
      if (criticalOperationCoordinator.hasCriticalOperations() && reason !== 'manual') {
        // Defer non-manual TPSL fetches during critical operations
        criticalOperationCoordinator.deferOperation(
          `tpsl_fetch_${walletAddress.substring(0, 8)}_${reason}`,
          () => this.performTPSLFetch(walletAddress, reason, forceRefresh),
          reason === 'startup' ? 'medium' : 'low', // Startup has medium priority
          5000  // Max 5 second delay
        );
        console.log(`⏸️ Deferred TPSL fetch for ${walletAddress.substring(0, 8)}... (reason: ${reason})`);
        return;
      }
    } catch (error) {
      // If coordinator is not available, continue with normal fetching
    }

    // Perform fetch immediately if no critical operations or manual request
    await this.performTPSLFetch(walletAddress, reason, forceRefresh);
  }

  /**
   * ✅ NEW: Extracted TPSL fetch logic for reuse by deferred operations
   */
  private async performTPSLFetch(
    walletAddress: string,
    reason: 'startup' | 'tpsl_placed' | 'tpsl_updated' | 'tpsl_cancelled' | 'position_closed' | 'manual',
    forceRefresh: boolean
  ): Promise<void> {
    const walletState = this.walletStates.get(walletAddress);
    if (!walletState) {
      console.warn(`⚠️ Wallet ${walletAddress.substring(0, 8)}... not initialized for deferred TPSL fetch`);
      return;
    }

    try {
      console.log(`🔄 Fetching TPSL orders for ${walletAddress.substring(0, 8)}... (reason: ${reason})`);

      const resultAction = await store.dispatch(fetchTPSLOrders({
        walletAddress,
        forceRefresh
      }));

      if (fetchTPSLOrders.fulfilled.match(resultAction)) {
        const orders = resultAction.payload.orders || [];
        walletState.hasTPSLOrders = orders.length > 0;
        walletState.lastFetch = Date.now();
        walletState.failureCount = 0;

        console.log(`✅ Fetched ${orders.length} TPSL orders (reason: ${reason})`);

        // Only trigger position refresh if we have orders and it's not from cache
        if (!resultAction.payload.fromCache && orders.length > 0) {
          setTimeout(() => {
            store.dispatch(fetchUserPositions({ 
              walletAddress, 
              forceRefresh: true, 
              source: 'tpsl_integration' 
            }));
          }, 200);
        }
      } else {
        walletState.failureCount++;
        console.warn(`⚠️ Failed to fetch TPSL orders (reason: ${reason})`);
      }

    } catch (error) {
      console.error(`❌ Error fetching TPSL orders (reason: ${reason}):`, error);
      walletState.failureCount++;
    }
  }

  /**
   * Clean up wallet state
   */
  public cleanupWallet(walletAddress: string): void {
    this.walletStates.delete(walletAddress);
    console.log(`🧹 Cleaned up orders service for ${walletAddress.substring(0, 8)}...`);
  }

  /**
   * Stop all active services
   */
  public stopAllPolling(): void {
    this.walletStates.clear();
    console.log(`🛑 Stopped all event-driven orders services`);
  }

  /**
   * Check if wallet has TPSL orders
   */
  public hasTPSLOrders(walletAddress: string): boolean {
    const walletState = this.walletStates.get(walletAddress);
    return walletState?.hasTPSLOrders || false;
  }

  /**
   * Check if orders service is active for a wallet
   */
  public isPollingActive(walletAddress: string): boolean {
    return this.walletStates.has(walletAddress);
  }

  /**
   * Get service status for debugging
   */
  public getPollingStatus(): {
    activeWallets: number;
    walletStates: Record<string, { 
      hasTPSLOrders: boolean; 
      lastFetch: number; 
      failureCount: number;
    }>;
  } {
    const walletStates: Record<string, any> = {};
    
    this.walletStates.forEach((state, walletAddress) => {
      walletStates[walletAddress.substring(0, 8)] = {
        hasTPSLOrders: state.hasTPSLOrders,
        lastFetch: state.lastFetch,
        failureCount: state.failureCount,
      };
    });

    return {
      activeWallets: this.walletStates.size,
      walletStates,
    };
  }

  /**
   * Manually trigger orders refresh for a wallet
   */
  public async triggerManualRefresh(walletAddress: string): Promise<void> {
    await this.fetchTPSLOrders(walletAddress, 'manual');
  }
}

// Export singleton instance
export const ordersPollingService = OrdersPollingService.getInstance();
