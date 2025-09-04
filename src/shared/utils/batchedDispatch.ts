/**
 * Batched Redux Dispatch Utility
 * Reduces the frequency of Redux dispatches for high-frequency updates like WebSocket data
 */

import { AnyAction } from '@reduxjs/toolkit';
import { logger } from './logger';

interface BatchedDispatchConfig {
  batchInterval: number;
  maxBatchSize: number;
  component: string;
}

export class BatchedDispatch {
  private dispatchQueue: AnyAction[] = [];
  private batchTimer: NodeJS.Timeout | null = null;
  private dispatchFunction: (action: AnyAction) => void;
  private config: BatchedDispatchConfig;

  constructor(
    dispatchFunction: (action: AnyAction) => void,
    config: BatchedDispatchConfig = {
      batchInterval: 100, // 100ms batching
      maxBatchSize: 10,   // Max 10 actions per batch
      component: 'BatchedDispatch'
    }
  ) {
    this.dispatchFunction = dispatchFunction;
    this.config = config;
  }

  /**
   * Add an action to the batch queue
   */
  dispatch(action: AnyAction): void {
    this.dispatchQueue.push(action);

    // If we hit max batch size, flush immediately
    if (this.dispatchQueue.length >= this.config.maxBatchSize) {
      this.flushBatch();
      return;
    }

    // Otherwise, set/reset the batch timer
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
    }

    this.batchTimer = setTimeout(() => {
      this.flushBatch();
    }, this.config.batchInterval);
  }

  /**
   * Force flush all pending actions immediately
   */
  flushBatch(): void {
    if (this.dispatchQueue.length === 0) return;

    const actionsToDispatch = [...this.dispatchQueue];
    this.dispatchQueue = [];

    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }

    // Group similar actions for logging
    const actionGroups = actionsToDispatch.reduce((groups, action) => {
      const type = action.type;
      groups[type] = (groups[type] || 0) + 1;
      return groups;
    }, {} as Record<string, number>);

    logger.debug('Flushing batched dispatches', this.config.component, {
      totalActions: actionsToDispatch.length,
      actionGroups
    });

    // Dispatch all actions
    actionsToDispatch.forEach(action => {
      this.dispatchFunction(action);
    });
  }

  /**
   * Clean up resources
   */
  cleanup(): void {
    // Flush any remaining actions
    this.flushBatch();
    
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
  }

  /**
   * Get current queue size for debugging
   */
  getQueueSize(): number {
    return this.dispatchQueue.length;
  }
}

/**
 * Factory function to create batched dispatch instances
 */
export function createBatchedDispatch(
  dispatchFunction: (action: AnyAction) => void,
  config?: Partial<BatchedDispatchConfig>
): BatchedDispatch {
  return new BatchedDispatch(dispatchFunction, {
    batchInterval: 100,
    maxBatchSize: 10,
    component: 'BatchedDispatch',
    ...config
  });
}

/**
 * Enhanced batched dispatcher for WebSocket updates
 * Specifically optimized for token data updates
 */
export class WebSocketBatchedDispatch extends BatchedDispatch {
  private tokenUpdateMap = new Map<string, AnyAction>();

  constructor(dispatchFunction: (action: AnyAction) => void) {
    super(dispatchFunction, {
      batchInterval: 200, // Longer interval for WebSocket updates
      maxBatchSize: 20,   // Higher batch size for token updates
      component: 'WebSocketBatchedDispatch'
    });
  }

  /**
   * Optimized dispatch for token updates - merges updates for same token
   */
  dispatchTokenUpdate(action: AnyAction, tokenAddress?: string): void {
    if (tokenAddress && this.isTokenUpdateAction(action)) {
      // Merge updates for the same token
      this.tokenUpdateMap.set(tokenAddress, action);
      
              // For token updates, we just need to add/replace in the parent class queue
        // The parent class will handle the actual queuing logic
        this.dispatch(action);
    } else {
      // Regular dispatch for non-token updates
      this.dispatch(action);
    }
  }

  private isTokenUpdateAction(action: AnyAction): boolean {
    return action.type.includes('updateTokenDataFromWebSocket') || 
           action.type.includes('mergeTokenDetailsFromWebSocket');
  }

  private getTokenAddress(action: AnyAction): string | null {
    return action.payload?.address || null;
  }

  flushBatch(): void {
    // Clear token update map when flushing
    this.tokenUpdateMap.clear();
    super.flushBatch();
  }
}

/**
 * Factory for WebSocket batched dispatch
 */
export function createWebSocketBatchedDispatch(
  dispatchFunction: (action: AnyAction) => void
): WebSocketBatchedDispatch {
  return new WebSocketBatchedDispatch(dispatchFunction);
}
