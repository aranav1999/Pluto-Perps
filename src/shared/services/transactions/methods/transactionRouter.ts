import {
  Connection,
  PublicKey,
  TransactionInstruction,
  SystemProgram,
} from '@solana/web3.js';
import { TransactionService } from '@/modules/wallet-providers/services/transaction/transactionService';
import { sendJitoBundleTransaction } from './jito';
import { waitForConfirmation, createFilteredStatusCallback } from '../core';
import { JITO_BUNDLE_URL } from '../core/constants';
import { PUBLIC_KEYS } from '@/shared/config/constants';

export interface TransactionOptions {
  useJitoBundle?: boolean;
  fallbackToStandard?: boolean;
  confirmTransaction?: boolean;
  onStatusUpdate?: (status: string) => void;
  maxRetries?: number;
}

export interface TransactionRouterParams {
  instructions: TransactionInstruction[];
  feePayer: PublicKey;
  walletProvider: any;
  connection: Connection;
  options?: TransactionOptions;
}

/**
 * Smart transaction router that chooses between Jito bundles and standard transactions
 * with intelligent fallback mechanisms
 */
/**
 * Jito tip configuration
 */
export const JITO_TIP_CONFIG = {
  // Tip amounts in lamports
  DEFAULT: 50_000,     // 0.00005 SOL - Default for deposits/withdraws
  LOW: 10_000,         // 0.00001 SOL - Low priority
  MEDIUM: 50_000,      // 0.00005 SOL - Medium priority  
  HIGH: 100_000,       // 0.0001 SOL  - High priority
  URGENT: 500_000,     // 0.0005 SOL  - Urgent priority
  
  // Minimum tip required by Jito
  MINIMUM: 1_000,      // 0.000001 SOL
};

export class TransactionRouter {
  
  /**
   * Route transaction through the most appropriate method (Jito bundle or standard)
   */
  static async routeTransaction({
    instructions,
    feePayer,
    walletProvider,
    connection,
    options = {}
  }: TransactionRouterParams): Promise<string> {
    const {
      useJitoBundle = false,
      fallbackToStandard = true,
      confirmTransaction = false,
      onStatusUpdate,
      maxRetries = 3
    } = options;

    const startTime = performance.now();
    const filteredStatusCallback = onStatusUpdate 
      ? createFilteredStatusCallback(onStatusUpdate)
      : undefined;

    console.log(`🚦 [TRANSACTION ROUTER] Starting transaction routing with:`, {
      useJitoBundle,
      fallbackToStandard,
      confirmTransaction,
      instructionCount: instructions.length
    });

    // Try Jito bundle first if enabled and available
    if (useJitoBundle && JITO_BUNDLE_URL) {
      try {
        filteredStatusCallback?.('🚀 Processing with Jito bundle...');
        const signature = await this.executeJitoBundle({
          instructions,
          feePayer,
          walletProvider,
          connection,
          onStatusUpdate: filteredStatusCallback
        });
        
        const totalTime = performance.now() - startTime;
        console.log(`✅ [JITO SUCCESS] Transaction completed in ${totalTime.toFixed(0)}ms: ${signature}`);
        
        // Start background confirmation if needed
        if (confirmTransaction) {
          this.startBackgroundConfirmation(signature, connection, filteredStatusCallback);
        }
        
        return signature;
        
      } catch (jitoError) {
        const jitoTime = performance.now() - startTime;
        console.warn(`⚠️ [JITO FAILED] Jito bundle failed after ${jitoTime.toFixed(0)}ms:`, jitoError);
        
        if (!fallbackToStandard) {
          throw jitoError;
        }
        
        filteredStatusCallback?.('🔄 Jito failed, falling back to standard transaction...');
      }
    }

    // Execute standard transaction (either as primary choice or fallback)
    try {
      const signature = await this.executeStandardTransaction({
        instructions,
        feePayer,
        walletProvider,
        connection,
        confirmTransaction,
        onStatusUpdate: filteredStatusCallback,
        maxRetries
      });
      
      const totalTime = performance.now() - startTime;
      console.log(`✅ [STANDARD SUCCESS] Transaction completed in ${totalTime.toFixed(0)}ms: ${signature}`);
      
      return signature;
      
    } catch (standardError) {
      const totalTime = performance.now() - startTime;
      console.error(`❌ [TRANSACTION FAILED] All methods failed after ${totalTime.toFixed(0)}ms:`, standardError);
      throw standardError;
    }
  }

  /**
   * Execute transaction using Jito bundle with proper provider handling
   */
  private static async executeJitoBundle({
    instructions,
    feePayer,
    walletProvider,
    connection,
    onStatusUpdate
  }: {
    instructions: TransactionInstruction[];
    feePayer: PublicKey;
    walletProvider: any;
    connection: Connection;
    onStatusUpdate?: (status: string) => void;
  }): Promise<string> {
    
    const jitoStart = performance.now();
    console.log('🚀 [JITO] Executing Jito bundle transaction...');
    
    console.log(`📦 [JITO] Creating bundle with ${instructions.length} instructions`);
    
    // ✅ ADD JITO TIP: Create tip instruction for bundle prioritization
    const tipAmount = this.getTipAmount('deposit'); // Default to deposit tip amount
    const tipInstruction = this.createJitoTipInstruction(feePayer, tipAmount);
    
    // Add tip instruction to the bundle
    const instructionsWithTip = [...instructions, tipInstruction];
    console.log(`💰 [JITO] Added tip instruction, bundle now has ${instructionsWithTip.length} instructions`);
    
    // ✅ CRITICAL FIX: Get the actual provider with proper enhancement
    let enhancedProvider = walletProvider;
    
    console.log('🔧 [JITO] Starting provider enhancement process...');
    console.log('🔧 [JITO] Original provider type:', typeof walletProvider);
    console.log('🔧 [JITO] Original provider properties:', walletProvider ? Object.keys(walletProvider).join(',') : 'null');
    
    // If this is a StandardWallet, get the actual provider
    if (walletProvider && typeof walletProvider.getProvider === 'function') {
      try {
        console.log('🔧 [JITO] Getting provider from StandardWallet...');
        enhancedProvider = await walletProvider.getProvider();
        console.log('🔧 [JITO] Got provider from StandardWallet:', typeof enhancedProvider);
        console.log('🔧 [JITO] Provider has request method:', typeof enhancedProvider?.request);
      } catch (error) {
        console.warn('⚠️ [JITO] Failed to get provider from StandardWallet:', error);
        enhancedProvider = walletProvider; // Keep original provider
      }
    }
    
    // ✅ CRITICAL FIX: ALWAYS enhance the provider since Jito needs specific request method
    console.log('🔧 [JITO] Checking provider request method:', typeof enhancedProvider?.request);
    
    if (!enhancedProvider || typeof enhancedProvider.request !== 'function') {
      console.log('🔧 [JITO] Provider missing request method, creating enhanced provider...');
      
      // Get useWallet for proper signing functions  
      // Note: Using require instead of dynamic import for compatibility
      const useWalletModule = require('@/modules/wallet-providers/hooks/useWallet');
      const useWallet = useWalletModule.useWallet;
      
      try {
        // Create enhanced provider using useWallet signing functions
        const walletHook = useWallet();
        
        enhancedProvider = {
          request: async ({ method, params }: any) => {
            console.log(`🔧 [JITO Enhanced] Method requested: ${method}`);
            
            if (method === 'signAndSendTransaction') {
              const { transaction } = params;
              console.log('🔧 [JITO Enhanced] Processing signAndSendTransaction');
              
              try {
                // Use the wallet hook's transaction signing method
                const signature = await walletHook.sendTransaction(transaction, connection, {
                  confirmTransaction: false
                });
                console.log('🔧 [JITO Enhanced] Transaction signed successfully:', signature);
                return { signature };
              } catch (error) {
                console.error('🔧 [JITO Enhanced] Transaction signing failed:', error);
                throw error;
              }
            }
            
            throw new Error(`Method ${method} not supported by Jito enhanced provider`);
          }
        };
        
        console.log('✅ [JITO] Successfully created enhanced provider with useWallet');
      } catch (error: any) {
        console.error('❌ [JITO] Failed to create enhanced provider:', error);
        throw new Error(`Failed to create enhanced provider for Jito: ${error?.message || 'Unknown error'}`);
      }
    } else {
      console.log('✅ [JITO] Provider already has request method, using directly');
    }
    
    // Execute Jito bundle transaction with enhanced provider and tip
    const signature = await sendJitoBundleTransaction({
      provider: enhancedProvider,
      instructions: instructionsWithTip, // Use instructions with tip
      walletPublicKey: feePayer,
      connection,
      onStatusUpdate
    });
    
    const jitoTime = performance.now() - jitoStart;
    console.log(`⚡ [JITO] Bundle executed in ${jitoTime.toFixed(0)}ms, signature: ${signature}`);
    
    return signature;
  }

  /**
   * Execute standard transaction
   */
  private static async executeStandardTransaction({
    instructions,
    feePayer,
    walletProvider,
    connection,
    confirmTransaction,
    onStatusUpdate,
    maxRetries
  }: {
    instructions: TransactionInstruction[];
    feePayer: PublicKey;
    walletProvider: any;
    connection: Connection;
    confirmTransaction: boolean;
    onStatusUpdate?: (status: string) => void;
    maxRetries: number;
  }): Promise<string> {
    
    const standardStart = performance.now();
    console.log('⚡ [STANDARD] Executing standard transaction...');
    
    console.log(`📋 [STANDARD] Created transaction with ${instructions.length} instructions`);
    
    // Execute through existing TransactionService
    const signature = await TransactionService.signAndSendTransaction(
      {
        type: 'instructions',
        instructions,
        feePayer
      },
      walletProvider,
      {
        connection,
        confirmTransaction,
        maxRetries,
        statusCallback: onStatusUpdate
      }
    );
    
    const standardTime = performance.now() - standardStart;
    console.log(`📤 [STANDARD] Transaction executed in ${standardTime.toFixed(0)}ms, signature: ${signature}`);
    
    return signature;
  }

  /**
   * Start background confirmation tracking
   */
  private static startBackgroundConfirmation(
    signature: string,
    connection: Connection,
    onStatusUpdate?: (status: string) => void
  ): void {
    console.log(`🔍 [BACKGROUND] Starting confirmation tracking for: ${signature}`);
    
    waitForConfirmation(signature, connection, onStatusUpdate)
      .then(isSuccess => {
        if (isSuccess) {
          console.log(`✅ [BACKGROUND] Transaction confirmed: ${signature}`);
          onStatusUpdate?.('✅ Transaction confirmed');
        } else {
          console.warn(`⚠️ [BACKGROUND] Transaction failed confirmation: ${signature}`);
          onStatusUpdate?.('⚠️ Transaction failed');
        }
      })
      .catch(error => {
        console.error(`❌ [BACKGROUND] Confirmation error for ${signature}:`, error);
        onStatusUpdate?.('❌ Confirmation failed');
      });
  }

  /**
   * Get recommended transaction options based on operation type
   */
  static getRecommendedOptions(operationType: 'deposit' | 'withdraw' | 'swap' | 'trade'): TransactionOptions {
    switch (operationType) {
      case 'deposit':
      case 'withdraw':
        return {
          useJitoBundle: true,        // High priority operations
          fallbackToStandard: true,   // Always allow fallback
          confirmTransaction: false   // Async confirmation
        };
      
      case 'swap':
        return {
          useJitoBundle: true,
          fallbackToStandard: true,
          confirmTransaction: false
        };
        
      case 'trade':
        return {
          useJitoBundle: false,       // Speed critical, but let user choose
          fallbackToStandard: true,
          confirmTransaction: false
        };
        
      default:
        return {
          useJitoBundle: false,
          fallbackToStandard: true,
          confirmTransaction: true
        };
    }
  }

  /**
   * Create Jito tip instruction
   */
  private static createJitoTipInstruction(
    fromPubkey: PublicKey, 
    tipAmount: number = JITO_TIP_CONFIG.DEFAULT
  ): TransactionInstruction {
    // Select random tip account to reduce contention
    const tipAccounts = PUBLIC_KEYS.jitoTipAccounts;
    const randomTipAccount = tipAccounts[Math.floor(Math.random() * tipAccounts.length)];
    
    console.log(`💰 [JITO TIP] Creating tip instruction: ${tipAmount} lamports to ${randomTipAccount}`);
    
    return SystemProgram.transfer({
      fromPubkey,
      toPubkey: new PublicKey(randomTipAccount),
      lamports: Math.max(tipAmount, JITO_TIP_CONFIG.MINIMUM),
    });
  }

  /**
   * Get tip amount based on operation type and priority
   */
  private static getTipAmount(operationType?: 'deposit' | 'withdraw' | 'swap' | 'trade', priority?: 'low' | 'medium' | 'high' | 'urgent'): number {
    if (priority) {
      switch (priority) {
        case 'low': return JITO_TIP_CONFIG.LOW;
        case 'medium': return JITO_TIP_CONFIG.MEDIUM;
        case 'high': return JITO_TIP_CONFIG.HIGH;
        case 'urgent': return JITO_TIP_CONFIG.URGENT;
      }
    }

    // Default tip amounts based on operation type
    switch (operationType) {
      case 'deposit':
      case 'withdraw':
        return JITO_TIP_CONFIG.DEFAULT; // Medium priority for critical ops
      case 'swap':
        return JITO_TIP_CONFIG.MEDIUM;  // Higher priority for time-sensitive swaps
      case 'trade':
        return JITO_TIP_CONFIG.HIGH;    // High priority for trading
      default:
        return JITO_TIP_CONFIG.DEFAULT;
    }
  }
}