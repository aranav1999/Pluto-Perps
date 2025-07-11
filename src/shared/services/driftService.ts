import {
  BN,
  DriftClient,
  User,
  getMarketOrderParams,
  getLimitOrderParams,
  MarketType,
  OrderParams,
  PositionDirection,
  Wallet,
  generateSignedMsgUuid,
  isVariant,
  Order,
  PerpPosition,
  SpotPosition,
  PerpMarketAccount,
  IWallet,
  TxParams,
  OrderType,
  getTriggerLimitOrderParams,
  OrderTriggerCondition,
  getTriggerMarketOrderParams,
} from '@drift-labs/sdk';
import { getAssociatedTokenAddress, NATIVE_MINT, createAssociatedTokenAccountInstruction, createSyncNativeInstruction, createCloseAccountInstruction } from '@solana/spl-token';
import {
  Connection,
  Transaction,
  TransactionInstruction,
  PublicKey, SystemProgram,
} from '@solana/web3.js';
import axios from 'axios';
import { DriftMarket } from '../types/drift';
import { TransactionService } from '@/modules/wallet-providers/services/transaction/transactionService';
import { StandardWallet } from '@/modules/wallet-providers/types';

const SWIFT_API_URL = 'https://swift.drift.trade/orders';
const DATA_API_URL = 'https://data.api.drift.trade';

interface DriftWallet extends IWallet {
  signMessage(message: Uint8Array): Promise<string>;
}

export class DriftService {
  private driftClient: DriftClient;
  private connection: Connection;
  private wallet: DriftWallet;
  private standardWallet: StandardWallet;
  private isInitialized = false;

  // ✅ Add callback for perp operation completion
  public onPerpOperationCompleted?: (
    operationType: 'deposit' | 'withdraw',
    amount: number,
    txSignature: string
  ) => void;

  constructor(
    connection: Connection,
    wallet: DriftWallet,
    standardWallet?: StandardWallet,
  ) {
    this.connection = connection;
    this.wallet = wallet;
    this.standardWallet = standardWallet!; // We'll pass this from the hook
    this.driftClient = new DriftClient({
      connection: this.connection,
      wallet: this.wallet,
      env: 'mainnet-beta',
    });
  }

  public async init(): Promise<boolean> {
    if (this.isInitialized) {
      console.log('DriftService already initialized.');
      return true;
    }
    console.log('Initializing DriftService...');
    try {
      await this.driftClient.subscribe();
      this.isInitialized = true;
      console.log('DriftService initialized and subscribed.');
      return this.isInitialized;
    } catch (error) {
      console.error('Failed to initialize DriftService:', error);
      this.isInitialized = false;
      throw error;
    }
  }

  public getDriftClient(): DriftClient {
    return this.driftClient;
  }

  public async cleanup(): Promise<void> {
    if (this.isInitialized) {
      console.log('Cleaning up DriftService...');
      try {
        await this.driftClient.unsubscribe();
        this.isInitialized = false;
        console.log('DriftService cleanup completed.');
      } catch (error) {
        console.error('Error during DriftService cleanup:', error);
      }
    }
  }

  /**
   * Helper method to sign and send transactions using the existing TransactionService
   */
  private async signAndSendTransaction(
    instructions: TransactionInstruction[],
  ): Promise<string> {
    if (!this.standardWallet) {
      throw new Error('StandardWallet not provided to DriftService');
    }

    try {
      const signature = await TransactionService.signAndSendTransaction(
        {
          type: 'instructions',
          instructions,
          feePayer: this.wallet.publicKey,
        },
        this.standardWallet,
        {
          connection: this.connection,
          confirmTransaction: true,
        },
      );

      return signature;
    } catch (error) {
      console.error('Error signing and sending transaction:', error);
      throw error;
    }
  }

  public getPerpMarketAccount(
    marketIndex: number,
  ): PerpMarketAccount | undefined {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    return this.driftClient.getPerpMarketAccount(marketIndex);
  }

  public getUser(): User {
    const userId = this.driftClient.getUser().userAccountPublicKey
    return this.driftClient.getUser();
  }

  public async hasUserAccount(): Promise<boolean> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    try {
      return await this.driftClient.getUser().exists();
    } catch (error) {
      // If user doesn't exist, getUser() throws an error instead of returning false
      console.log('User account does not exist:', error);
      return false;
    }
  }

  public async hasSwiftAccount(): Promise<boolean> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    try {
      const accountInfo = await this.getSwiftAccountInfo();
      console.log(
        'Swift account public key:',
        accountInfo.publicKey?.toBase58(),
      );
      console.log('Swift account exists:', accountInfo.exists);
      return accountInfo.exists;
    } catch (error) {
      console.log('Error checking Swift account existence:', error);
      return false;
    }
  }

  /**
   * Get the Swift account public key for the current user (derived deterministically)
   * This will always return the public key, regardless of whether the account exists on-chain
   * @returns The Swift account public key or null if there's an error
   */
  public async getSwiftAccountPublicKey(): Promise<PublicKey | null> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    try {
      // Get the Swift account public key (this will always return the key, regardless of whether account exists)
      const [signedMsgUserAccountPublicKey] =
        await this.driftClient.getInitializeSignedMsgUserOrdersAccountIx(
          this.wallet.publicKey,
          32, // Default number of orders
        );
      return signedMsgUserAccountPublicKey;
    } catch (error) {
      console.log('Failed to get Swift account public key:', error);
      return null;
    }
  }

  /**
   * Get the Swift account info if it exists on-chain
   * @returns Object containing the public key and whether the account exists
   */
  public async getSwiftAccountInfo(): Promise<{
    publicKey: PublicKey | null;
    exists: boolean;
    accountInfo?: any;
  }> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    try {
      const publicKey = await this.getSwiftAccountPublicKey();
      if (!publicKey) {
        return { publicKey: null, exists: false };
      }

      const accountInfo = await this.connection.getAccountInfo(publicKey);
      const exists = accountInfo !== null;

      return {
        publicKey,
        exists,
        accountInfo: exists ? accountInfo : undefined,
      };
    } catch (error) {
      console.log('Error getting Swift account info:', error);
      return { publicKey: null, exists: false };
    }
  }

  /**
   * Initialize Swift account independently for users who already have a Drift account
   * This allows users to set up Swift trading capabilities without placing an order
   * @param numOrders - Number of orders the Swift account can handle (default: 32)
   * @returns Object containing transaction signature and public key
   */
  public async initializeSwiftAccount(numOrders: number = 32): Promise<{
    swiftAccountTxSig: string;
    swiftAccountPublicKey: PublicKey;
  }> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists
    const userExists = await this.hasUserAccount();
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize user account first.',
      );
    }

    // Check if Swift account already exists
    const swiftAccountExists = await this.hasSwiftAccount();
    if (swiftAccountExists) {
      const existingPubKey = await this.getSwiftAccountPublicKey();
      console.log('Swift account already exists:', existingPubKey?.toBase58());
      throw new Error('Swift account already exists for this user.');
    }

    console.log('Initializing Swift account...');

    try {
      const txParams: TxParams = {
        computeUnits: 200_000,
        computeUnitsPrice: 50_000,
      };

      const [publicKey, ix] =
        await this.driftClient.getInitializeSignedMsgUserOrdersAccountIx(
          this.wallet.publicKey,
          numOrders,
        );
      const tx = await this.driftClient.buildTransaction([ix], txParams);
      console.log('Swift account initialization instruction:', ix);

      await this.wallet.signTransaction(tx as Transaction);
      const txSig = await this.connection.sendRawTransaction(tx.serialize());

      console.log(`Swift account initialized successfully.`);
      console.log(`Swift account TxSig: ${txSig}`);
      console.log(`Swift account PublicKey: ${publicKey.toBase58()}`);

      // Wait for confirmation
      await this.connection.confirmTransaction(txSig, 'confirmed');
      console.log('Swift account confirmed and ready for orders');

      return {
        swiftAccountTxSig: txSig,
        swiftAccountPublicKey: publicKey,
      };
    } catch (error) {
      console.error('Failed to initialize Swift account:', error);
      throw new Error('Failed to initialize Swift account. Please try again.');
    }
  }

  /**
   * Check if Swift account exists and initialize it if needed
   * This is a convenience method that ensures Swift account is ready for order placement
   * @param numOrders - Number of orders the Swift account can handle (default: 32)
   * @returns Object containing Swift account existence status and initialization results
   */
  public async checkAndInitializeSwiftAccount(numOrders: number = 32): Promise<{
    swiftAccountExists: boolean;
    swiftAccountTxSig?: string;
    swiftAccountPublicKey?: PublicKey;
  }> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists
    const userExists = await this.hasUserAccount();
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize user account first.',
      );
    }

    const swiftAccountExists = await this.hasSwiftAccount();
    if (swiftAccountExists) {
      console.log('Swift account already exists.');
      const existingPubKey = await this.getSwiftAccountPublicKey();
      return {
        swiftAccountExists: true,
        swiftAccountPublicKey: existingPubKey || undefined,
      };
    }

    console.log('Swift account not found, initializing...');
    try {
      const initResult = await this.initializeSwiftAccount(numOrders);
      return {
        swiftAccountExists: false,
        swiftAccountTxSig: initResult.swiftAccountTxSig,
        swiftAccountPublicKey: initResult.swiftAccountPublicKey,
      };
    } catch (error) {
      console.error('Failed to initialize Swift account:', error);
      throw error;
    }
  }

  public async initializeUserAccount(): Promise<{
    userAccountTxSig: string;
    swiftAccountTxSig?: string;
    swiftAccountPublicKey?: PublicKey;
  }> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Get the instructions for initializing user account
    const [instructions] = await this.driftClient.getInitializeUserAccountIxs();

    // Use TransactionService to sign and send
    const userAccountTxSig = await this.signAndSendTransaction(instructions);

    // Wait for transaction confirmation and refresh user data
    await this.connection.confirmTransaction(userAccountTxSig, 'confirmed');

    // Refresh the user account data in DriftClient
    await this.driftClient.fetchAccounts();

    console.log('User account initialized successfully');

    // Initialize Swift account for placing long/short trade orders
    let swiftAccountTxSig: string | undefined;
    let swiftAccountPublicKey: PublicKey | undefined;

    try {
      console.log('Initializing Swift account for order placement...');

      // Initialize Swift account with default 32 orders capacity
      const numOrders = 32;
      const txParams: TxParams = {
        computeUnits: 200_000,
        computeUnitsPrice: 50_000,
      };

      const [swiftTxSig, swiftPubKey] =
        await this.driftClient.initializeSignedMsgUserOrders(
          this.wallet.publicKey,
          numOrders,
          txParams,
        );

      swiftAccountTxSig = swiftTxSig;
      swiftAccountPublicKey = swiftPubKey;

      console.log(
        `Swift account initialized successfully. TxSig: ${swiftTxSig}, PublicKey: ${swiftPubKey.toBase58()}`,
      );
    } catch (error) {
      console.error('Failed to initialize Swift account:', error);
      // Continue without Swift account - user can still use regular orders
      console.warn(
        'Continuing without Swift account. Swift orders will not be available.',
      );
    }

    return {
      userAccountTxSig,
      swiftAccountTxSig,
      swiftAccountPublicKey,
    };
  }

  /**
   * Checks if user account exists and initializes both regular user account and Swift account if needed.
   * Swift account is required for placing long/short trade orders using the Swift API.
   * @returns Object containing user existence status and transaction signatures for both accounts
   */
  public async checkAndInitializeUserAccount(): Promise<{
    userExists: boolean;
    userAccountTxSig?: string;
    swiftAccountTxSig?: string;
    swiftAccountPublicKey?: PublicKey;
  }> {
    if (!this.isInitialized) {
      await this.init();
    }
    const userExists = await this.hasUserAccount();
    if (userExists) {
      console.log('Drift user account already exists.');
      return { userExists: true };
    }

    console.log(
      'Drift user account not found, creating both user and Swift accounts...',
    );
    const initResult = await this.initializeUserAccount();
    console.log(
      `Initialized user account in transaction: ${initResult.userAccountTxSig}`,
    );

    if (initResult.swiftAccountTxSig) {
      console.log(
        `Initialized Swift account in transaction: ${initResult.swiftAccountTxSig}`,
      );
      console.log(
        `Swift account public key: ${initResult.swiftAccountPublicKey?.toBase58()}`,
      );
    }

    // Double-check that the account is now available
    const userExistsAfterInit = await this.hasUserAccount();
    if (!userExistsAfterInit) {
      console.warn(
        'User account may not be immediately available after initialization',
      );
    }

    return {
      userExists: false,
      userAccountTxSig: initResult.userAccountTxSig,
      swiftAccountTxSig: initResult.swiftAccountTxSig,
      swiftAccountPublicKey: initResult.swiftAccountPublicKey,
    };
  }

  public async deleteUserAccount(): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }

    const userAccount = user.getUserAccount();

    if (user.getActivePerpPositions().length > 0) {
      throw new Error(
        'Cannot delete account with open perpetual positions. Please close them first.',
      );
    }

    const hasSpotBalance = userAccount.spotPositions.some(
      spotPosition => !spotPosition.scaledBalance.isZero(),
    );
    if (hasSpotBalance) {
      throw new Error(
        'Cannot delete account with funds. Please withdraw all funds first.',
      );
    }

    const hasUnsettledPnl = userAccount.perpPositions.some(
      perpPosition => !perpPosition.quoteAssetAmount.isZero(),
    );
    if (hasUnsettledPnl) {
      throw new Error(
        'Cannot delete account with unsettled PnL. Please settle PnL first.',
      );
    }

    const txSig = await this.driftClient.deleteUser();
    return txSig;
  }

  public async deposit(
    amount: number,
    spotMarketIndex: number,
    isSol: boolean = false,
  ): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists before depositing
    const userExists = await this.hasUserAccount();
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize account first.',
      );
    }
    const spotMarket = this.driftClient.getSpotMarketAccount(spotMarketIndex);
    if (!spotMarket) {
      throw new Error(`Spot market with index ${spotMarketIndex} not found.`);
    }

    const amountBN = new BN(amount * 10 ** spotMarket.decimals);

    if (isSol) {
      const instructions: TransactionInstruction[] = [];
      const wsolAta = await getAssociatedTokenAddress(
        NATIVE_MINT,
        this.wallet.publicKey,
      );

      const accountInfo = await this.connection.getAccountInfo(wsolAta);
      if (!accountInfo) {
        instructions.push(
          createAssociatedTokenAccountInstruction(
            this.wallet.publicKey,
            wsolAta,
            this.wallet.publicKey,
            NATIVE_MINT,
          ),
        );
      }

      instructions.push(
        SystemProgram.transfer({
          fromPubkey: this.wallet.publicKey,
          toPubkey: wsolAta,
          lamports: amountBN.toNumber(),
        }),
      );
      instructions.push(createSyncNativeInstruction(wsolAta));

      const depositInstructions = await this.driftClient.getDepositTxnIx(
        amountBN,
        spotMarketIndex,
        wsolAta,
      );

      instructions.push(...depositInstructions);

      return await this.signAndSendTransaction(instructions);
    } else {
      const userTokenAccount = await getAssociatedTokenAddress(
        spotMarket.mint,
        this.wallet.publicKey,
      );

      console.log({
        userTokenAccount,
        amountBN: amountBN.toString(),
        spotMarketIndex,
        mint: spotMarket.mint.toBase58(),
      })

      // Get the instructions for deposit
      const instructions = await this.driftClient.getDepositTxnIx(
        amountBN,
        spotMarketIndex,
        userTokenAccount,
      );

      // Use TransactionService to sign and send
      const txSig = await this.signAndSendTransaction(instructions);

      console.log(`✅ Perp deposit completed: ${amount}, txSig: ${txSig}`);

      // ✅ Signal that a perp operation completed to trigger balance refresh
      // This will be handled by the application layer to refresh portfolio balances
      this.onPerpOperationCompleted?.('deposit', amount, txSig);

      return txSig;
    }
  }

  public async withdraw(
    amount: number,
    spotMarketIndex: number,
    isSol: boolean = false,
  ): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    const spotMarket = this.driftClient.getSpotMarketAccount(spotMarketIndex);
    if (!spotMarket) {
      throw new Error(`Spot market with index ${spotMarketIndex} not found.`);
    }

    console.log('spotMarket', spotMarket);

    const amountBN = new BN(amount * 10 ** spotMarket.decimals);

    if (isSol) {
      const instructions: TransactionInstruction[] = [];
      const wsolAta = await getAssociatedTokenAddress(
        NATIVE_MINT,
        this.wallet.publicKey,
      );

      const accountInfo = await this.connection.getAccountInfo(wsolAta);
      if (!accountInfo) {
        instructions.push(
          createAssociatedTokenAccountInstruction(
            this.wallet.publicKey,
            wsolAta,
            this.wallet.publicKey,
            NATIVE_MINT,
          ),
        );
      }

      const withdrawIx = await this.driftClient.getWithdrawIx(
        amountBN,
        spotMarketIndex,
        wsolAta,
      );
      instructions.push(withdrawIx);

      instructions.push(
        createCloseAccountInstruction(
          wsolAta,
          this.wallet.publicKey,
          this.wallet.publicKey,
        )
      );

      return await this.signAndSendTransaction(instructions);
    } else {
      const userTokenAccount = await getAssociatedTokenAddress(
        spotMarket.mint,
        this.wallet.publicKey,
      );

      // Get the instructions for withdraw
      const instruction = await this.driftClient.getWithdrawIx(
        amountBN,
        spotMarketIndex,
        userTokenAccount,
      );

      // Use TransactionService to sign and send
      const txSig = await this.signAndSendTransaction([instruction]);

      console.log(`✅ Perp withdraw completed: ${amount}, txSig: ${txSig}`);

      // ✅ Signal that a perp operation completed to trigger balance refresh
      // This will be handled by the application layer to refresh portfolio balances
      this.onPerpOperationCompleted?.('withdraw', amount, txSig);

      return txSig;
    }
  }

  public async placeSwiftMarketOrder(
    marketIndex: number,
    direction: PositionDirection,
    amount: number,
    stopLossPrice?: number,
    takeProfitPrice?: number,
  ) {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists
    const userExists = await this.hasUserAccount();
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize account first.',
      );
    }

    // Check if Swift account exists, if not, initialize it
    const swiftAccountExists = await this.hasSwiftAccount();
    if (!swiftAccountExists) {
      console.log(
        'Swift account not found. Initializing Swift account for order placement...',
      );
      try {
        const numOrders = 32; // Default number of orders
        const txParams: TxParams = {
          computeUnits: 200_000,
          computeUnitsPrice: 50_000,
        };

        const [swiftTxSig, swiftPubKey] =
          await this.driftClient.initializeSignedMsgUserOrders(
            this.wallet.publicKey,
            numOrders,
            txParams,
          );

        console.log(
          `Swift account initialized successfully for order placement.`,
        );
        console.log(`Swift account TxSig: ${swiftTxSig}`);
        console.log(`Swift account PublicKey: ${swiftPubKey.toBase58()}`);

        // Wait for confirmation
        await this.connection.confirmTransaction(swiftTxSig, 'confirmed');
        console.log('Swift account confirmed and ready for orders');
      } catch (error) {
        console.error('Failed to initialize Swift account:', error);
        throw new Error(
          'Failed to initialize Swift account required for order placement. Please try again.',
        );
      }
    } else {
      console.log(
        'Swift account already exists, proceeding with order placement',
      );
    }

    try {
      console.log(
        `Placing swift market order: ${direction} ${amount} on market ${marketIndex}`,
      );

      // 1. Define Order parameters
      const oracleInfo =
        this.driftClient.getOracleDataForPerpMarket(marketIndex);

      // Define auction prices
      const highPrice = oracleInfo.price.muln(101).divn(100); // 1% above oracle
      const lowPrice = oracleInfo.price.muln(99).divn(100); // 1% below oracle

      const orderParams: Partial<OrderParams> = getMarketOrderParams({
        marketIndex,
        marketType: MarketType.PERP,
        direction,
        baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
        auctionStartPrice: isVariant(direction, 'long') ? lowPrice : highPrice,
        auctionEndPrice: isVariant(direction, 'long') ? highPrice : lowPrice,
        auctionDuration: 50, // 50 slots auction
      });

      // 2. Generate and Sign order manually (bypassing SDK's internal signing)
      const slot = await this.connection.getSlot();
      let stopLossOrderParams = null;
      let takeProfitOrderParams = null;

      if (stopLossPrice !== undefined) {
        stopLossOrderParams = getTriggerMarketOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: direction === 'long' ? 'short' : 'long',
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition:
            direction === 'long'
              ? OrderTriggerCondition.BELOW
              : OrderTriggerCondition.ABOVE,
          triggerPrice: new BN(stopLossPrice * 1e6),
          reduceOnly: true,
        }) as any;
      }

      if (takeProfitPrice !== undefined) {
        takeProfitOrderParams = getTriggerMarketOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: direction === 'long' ? 'short' : 'long',
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition:
            direction === 'long'
              ? OrderTriggerCondition.ABOVE
              : OrderTriggerCondition.BELOW,
          triggerPrice: new BN(takeProfitPrice * 1e6),
          reduceOnly: true,
        }) as any;
      }

      const orderMessage = {
        signedMsgOrderParams: orderParams as OrderParams,
        subAccountId: this.driftClient.activeSubAccountId,
        slot: new BN(slot),
        uuid: generateSignedMsgUuid(),
        stopLossOrderParams,
        takeProfitOrderParams,
      };

      const borshBuf =
        this.driftClient.encodeSignedMsgOrderParamsMessage(orderMessage);
      const msgToSign = Buffer.from(borshBuf.toString('hex'));
      console.log('Generated order message buffer, length:', borshBuf.length);

      const signature = await this.wallet.signMessage(
        new Uint8Array(msgToSign),
      );

      const requestPayload = {
        market_index: marketIndex,
        market_type: 'perp',
        message: borshBuf.toString('hex'),
        signature: signature,
        taker_authority: this.wallet.publicKey.toBase58(),
      };

      console.log('Swift API request payload prepared');
      console.log('Payload detailsss:', requestPayload);

      try {
        console.log('Sending request to Swift API...');
        const response = await axios.post(SWIFT_API_URL, requestPayload, {
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
        });

        console.log('Swift API request completed successfully');
        console.log('Response status:', response.status);
        console.log('Response headers:', response.headers);
        console.log('Swift order response data:', response.data);

        // Log specific response details if available
        if (response.data) {
          console.log('Response data type:', typeof response.data);
          console.log('Response data keys:', Object.keys(response.data));

          // Log specific fields that might be present in the response
          if (response.data.orderId) {
            console.log('Order ID:', response.data.orderId);
          }
          if (response.data.status) {
            console.log('Order Status:', response.data.status);
          }
          if (response.data.message) {
            console.log('Response Message:', response.data.message);
          }
          if (response.data.error) {
            console.log('Response Error:', response.data.error);
          }
        }

        return response.data;
      } catch (error) {
        console.error('Error placing swift market order:', error);
        if (axios.isAxiosError(error) && error.response) {
          console.error('Swift API Error Response:', error.response.data);
        }
        throw error;
      }
    } catch (error) {
      throw error;
    }
  }

  /**
   * Place a Swift limit order for long/short positions
   * @param marketIndex - The market index to trade
   * @param direction - LONG or SHORT position
   * @param amount - The base asset amount to trade
   * @param price - The limit price for the order
   * @returns Response from Swift API
   */
  public async placeSwiftLimitOrder(
    marketIndex: number,
    direction: PositionDirection,
    amount: number,
    price: number,
  ) {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists
    const userExists = await this.hasUserAccount();
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize account first.',
      );
    }

    // Check if Swift account exists, if not, initialize it
    const swiftAccountExists = await this.hasSwiftAccount();
    if (!swiftAccountExists) {
      console.log(
        'Swift account not found. Initializing Swift account for order placement...',
      );
      try {
        const numOrders = 32; // Default number of orders
        const txParams: TxParams = {
          computeUnits: 200_000,
          computeUnitsPrice: 50_000,
        };

        const [swiftTxSig, swiftPubKey] =
          await this.driftClient.initializeSignedMsgUserOrders(
            this.wallet.publicKey,
            numOrders,
            txParams,
          );

        console.log(
          `Swift account initialized successfully for limit order placement.`,
        );
        console.log(`Swift account TxSig: ${swiftTxSig}`);
        console.log(`Swift account PublicKey: ${swiftPubKey.toBase58()}`);

        // Wait for confirmation
        await this.connection.confirmTransaction(swiftTxSig, 'confirmed');
        console.log('Swift account confirmed and ready for orders');
      } catch (error) {
        console.error('Failed to initialize Swift account:', error);
        throw new Error(
          'Failed to initialize Swift account required for order placement. Please try again.',
        );
      }
    } else {
      console.log(
        'Swift account already exists, proceeding with limit order placement',
      );
    }

    try {
      console.log(
        `Placing swift limit order: ${direction} ${amount} at price ${price} on market ${marketIndex}`,
      );

      // 1. Define Order parameters for limit order
      const orderParams: Partial<OrderParams> = getLimitOrderParams({
        marketIndex,
        marketType: MarketType.PERP,
        direction,
        baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
        price: new BN(price * 1e6), // Convert price to micro-units
        postOnly: false, // Allow limit orders that can be filled immediately
        reduceOnly: false, // Allow position size increases
      });

      // 2. Generate and Sign order
      const slot = await this.connection.getSlot();

      const orderMessage = {
        signedMsgOrderParams: orderParams as OrderParams,
        subAccountId: this.driftClient.activeSubAccountId,
        slot: new BN(slot),
        uuid: generateSignedMsgUuid(),
        stopLossOrderParams: null,
        takeProfitOrderParams: null,
      };

      const borshBuf =
        this.driftClient.encodeSignedMsgOrderParamsMessage(orderMessage);
      const msgToSign = Buffer.from(borshBuf.toString('hex'));
      console.log(
        'Generated limit order message buffer, length:',
        borshBuf.length,
      );

      const signature = await this.wallet.signMessage(
        new Uint8Array(msgToSign),
      );

      const requestPayload = {
        market_index: marketIndex,
        market_type: 'perp',
        message: borshBuf.toString('hex'),
        signature: signature,
        taker_authority: this.wallet.publicKey.toBase58(),
      };

      console.log('Swift API limit order request payload prepared');
      console.log('Payload details:', requestPayload);

      try {
        console.log('Sending limit order request to Swift API...');
        const response = await axios.post(SWIFT_API_URL, requestPayload, {
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
        });

        console.log('Swift API limit order request completed successfully');
        console.log('Response status:', response.status);
        console.log('Swift limit order response data:', response.data);

        return response.data;
      } catch (error) {
        console.error('Error placing swift limit order:', error);
        if (axios.isAxiosError(error) && error.response) {
          console.error('Swift API Error Response:', error.response.data);
        }
        throw error;
      }
    } catch (error) {
      console.error('Error placing swift limit order:', error);
      throw error;
    }
  }

  /**
   * Place a Swift trigger order (stop loss or take profit)
   * @param marketIndex - The market index to trade
   * @param direction - LONG or SHORT position direction for the trigger order
   * @param amount - The base asset amount to trade
   * @param triggerPrice - The price that triggers the order
   * @param orderType - 'market' for trigger market order, 'limit' for trigger limit order
   * @param limitPrice - The limit price (only used for limit trigger orders)
   * @param triggerCondition - ABOVE or BELOW trigger condition
   * @param reduceOnly - Whether this order should only reduce existing position
   * @returns Response from Swift API
   */
  public async placeSwiftTriggerOrder(
    marketIndex: number,
    direction: PositionDirection,
    amount: number,
    triggerPrice: number,
    orderType: 'market' | 'limit' = 'market',
    limitPrice?: number,
    triggerCondition?: OrderTriggerCondition,
    reduceOnly: boolean = true,
  ) {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists
    const userExists = await this.hasUserAccount();
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize account first.',
      );
    }

    // Check if Swift account exists, if not, initialize it
    const swiftAccountExists = await this.hasSwiftAccount();
    if (!swiftAccountExists) {
      console.log(
        'Swift account not found. Initializing Swift account for trigger order placement...',
      );
      try {
        const numOrders = 32; // Default number of orders
        const txParams: TxParams = {
          computeUnits: 200_000,
          computeUnitsPrice: 50_000,
        };

        const [swiftTxSig, swiftPubKey] =
          await this.driftClient.initializeSignedMsgUserOrders(
            this.wallet.publicKey,
            numOrders,
            txParams,
          );

        console.log(
          `Swift account initialized successfully for trigger order placement.`,
        );
        console.log(`Swift account TxSig: ${swiftTxSig}`);
        console.log(`Swift account PublicKey: ${swiftPubKey.toBase58()}`);

        // Wait for confirmation
        await this.connection.confirmTransaction(swiftTxSig, 'confirmed');
        console.log('Swift account confirmed and ready for trigger orders');
      } catch (error) {
        console.error('Failed to initialize Swift account:', error);
        throw new Error(
          'Failed to initialize Swift account required for trigger order placement. Please try again.',
        );
      }
    } else {
      console.log(
        'Swift account already exists, proceeding with trigger order placement',
      );
    }

    try {
      const triggerTypeStr =
        orderType === 'market' ? 'trigger market' : 'trigger limit';
      const directionStr =
        direction === 'long' || direction === 'LONG' ? 'LONG' : 'SHORT';
      console.log(
        `Placing swift ${triggerTypeStr} order: ${directionStr} ${amount} triggered at ${triggerPrice} on market ${marketIndex}`,
      );

      // 1. Ensure direction is in correct format
      const directionEnum =
        direction === 'long' || direction === 'LONG'
          ? PositionDirection.LONG
          : PositionDirection.SHORT;

      // 2. Determine trigger condition if not provided
      let finalTriggerCondition = triggerCondition;
      if (!finalTriggerCondition) {
        // Auto-determine trigger condition based on typical stop loss / take profit logic
        // For LONG positions: stop loss is BELOW current price, take profit is ABOVE
        // For SHORT positions: stop loss is ABOVE current price, take profit is BELOW
        const oracleInfo =
          this.driftClient.getOracleDataForPerpMarket(marketIndex);
        const currentPrice = oracleInfo.price.toNumber() / 1e6; // Convert from micro-units

        if (isVariant(directionEnum, 'short')) {
          // If we're placing a SHORT order (closing a LONG or opening SHORT)
          finalTriggerCondition = triggerPrice > currentPrice
            ? OrderTriggerCondition.ABOVE  // Take profit for LONG position
            : OrderTriggerCondition.BELOW; // Stop loss for LONG position
        } else {
          // If we're placing a LONG order (closing a SHORT or opening LONG)
          finalTriggerCondition =
            triggerPrice < currentPrice
              ? OrderTriggerCondition.BELOW // Stop loss for SHORT position
              : OrderTriggerCondition.ABOVE; // Take profit for SHORT position
        }
      }

      // 3. Define Order parameters based on order type
      let orderParams: Partial<OrderParams>;

      if (orderType === 'market') {
        orderParams = getTriggerMarketOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: directionEnum,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition: finalTriggerCondition,
          triggerPrice: new BN(triggerPrice * 1e6), // Convert to micro-units
          reduceOnly,
        });
      } else {
        // Trigger limit order
        if (!limitPrice) {
          throw new Error('Limit price is required for trigger limit orders');
        }

        orderParams = getTriggerLimitOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: directionEnum,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition: finalTriggerCondition,
          triggerPrice: new BN(triggerPrice * 1e6), // Convert to micro-units
          price: new BN(limitPrice * 1e6), // Convert limit price to micro-units
          reduceOnly,
        });
      }

      // 4. Generate and Sign order
      const slot = await this.connection.getSlot();

      const orderMessage = {
        signedMsgOrderParams: orderParams as OrderParams,
        subAccountId: this.driftClient.activeSubAccountId,
        slot: new BN(slot),
        uuid: generateSignedMsgUuid(),
        stopLossOrderParams: null,
        takeProfitOrderParams: null,
      };

      const borshBuf =
        this.driftClient.encodeSignedMsgOrderParamsMessage(orderMessage);
      const msgToSign = Buffer.from(borshBuf.toString('hex'));
      console.log(
        `Generated ${triggerTypeStr} order message buffer, length:`,
        borshBuf.length,
      );

      const signature = await this.wallet.signMessage(
        new Uint8Array(msgToSign),
      );

      const requestPayload = {
        market_index: marketIndex,
        market_type: 'perp',
        message: borshBuf.toString('hex'),
        signature: signature,
        taker_authority: this.wallet.publicKey.toBase58(),
      };

      console.log(`Swift API ${triggerTypeStr} order request payload prepared`);
      console.log('Payload details:', requestPayload);

      try {
        console.log(`Sending ${triggerTypeStr} order request to Swift API...`);
        const response = await axios.post(SWIFT_API_URL, requestPayload, {
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
        });

        console.log(
          `Swift API ${triggerTypeStr} order request completed successfully`,
        );
        console.log('Response status:', response.status);
        console.log(
          `Swift ${triggerTypeStr} order response data:`,
          response.data,
        );

        return response.data;
      } catch (error) {
        console.error(`Error placing swift ${triggerTypeStr} order:`, error);
        if (axios.isAxiosError(error) && error.response) {
          console.error('Swift API Error Response:', error.response.data);
        }
        throw error;
      }
    } catch (error) {
      console.error(`Error placing swift trigger order:`, error);
      throw error;
    }
  }

  /**
   * Convenience method to place a stop loss order directly on-chain
   * @param marketIndex - The market index to trade
   * @param amount - The base asset amount to trade
   * @param stopPrice - The stop loss trigger price
   * @param orderType - 'market' for stop market, 'limit' for stop limit
   * @param limitPrice - The limit price (only used for stop limit orders)
   * @returns Transaction signature
   */
  public async placeStopLoss(
    marketIndex: number,
    amount: number,
    stopPrice: number,
    orderType: 'market' | 'limit' = 'market',
    limitPrice?: number,
  ) {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists
    const userExists = await this.hasUserAccount();
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize account first.',
      );
    }

    // Get current position to determine the correct direction for stop loss
    const position = await this.getPerpPosition(marketIndex);
    if (!position || position.baseAssetAmount.isZero()) {
      throw new Error(
        `No open position found for market index ${marketIndex}. Cannot place stop loss.`,
      );
    }

    const isLong = position.baseAssetAmount.gt(new BN(0));
    const stopDirection = isLong
      ? PositionDirection.SHORT
      : PositionDirection.LONG;
    const triggerCondition = isLong
      ? OrderTriggerCondition.BELOW
      : OrderTriggerCondition.ABOVE;

    console.log(
      `Placing stop loss for ${isLong ? 'LONG' : 'SHORT'
      } position at price ${stopPrice}`,
    );

    try {
      // Create trigger order parameters
      let orderParams: OrderParams;

      if (orderType === 'market') {
        orderParams = getTriggerMarketOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: stopDirection,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition,
          triggerPrice: new BN(stopPrice * 1e6),
          reduceOnly: true,
        }) as OrderParams;
      } else {
        if (!limitPrice) {
          throw new Error('Limit price is required for stop limit orders');
        }

        orderParams = getTriggerLimitOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: stopDirection,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition,
          triggerPrice: new BN(stopPrice * 1e6),
          price: new BN(limitPrice * 1e6),
          reduceOnly: true,
        }) as OrderParams;
      }

      // Place the order directly on-chain
      const txSig = await this.driftClient.placePerpOrder(orderParams);
      console.log(`Stop loss order placed successfully. TxSig: ${txSig}`);

      return txSig;
    } catch (error) {
      console.error('Error placing stop loss order:', error);
      throw error;
    }
  }

  /**
   * Convenience method to place a take profit order directly on-chain
   * @param marketIndex - The market index to trade
   * @param amount - The base asset amount to trade
   * @param takeProfitPrice - The take profit trigger price
   * @param orderType - 'market' for take profit market, 'limit' for take profit limit
   * @param limitPrice - The limit price (only used for take profit limit orders)
   * @returns Transaction signature
   */
  public async placeTakeProfit(
    marketIndex: number,
    amount: number,
    takeProfitPrice: number,
    orderType: 'market' | 'limit' = 'market',
    limitPrice?: number,
  ) {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists
    const userExists = await this.hasUserAccount();
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize account first.',
      );
    }

    // Get current position to determine the correct direction for take profit
    const position = await this.getPerpPosition(marketIndex);
    if (!position || position.baseAssetAmount.isZero()) {
      throw new Error(
        `No open position found for market index ${marketIndex}. Cannot place take profit.`,
      );
    }

    const isLong = position.baseAssetAmount.gt(new BN(0));
    const takeProfitDirection = isLong
      ? PositionDirection.SHORT
      : PositionDirection.LONG;
    const triggerCondition = isLong
      ? OrderTriggerCondition.ABOVE
      : OrderTriggerCondition.BELOW;

    console.log(
      `Placing take profit for ${isLong ? 'LONG' : 'SHORT'
      } position at price ${takeProfitPrice}`,
    );

    try {
      // Create trigger order parameters
      let orderParams: OrderParams;

      if (orderType === 'market') {
        orderParams = getTriggerMarketOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: takeProfitDirection,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition,
          triggerPrice: new BN(takeProfitPrice * 1e6),
          reduceOnly: true,
        }) as OrderParams;
      } else {
        if (!limitPrice) {
          throw new Error(
            'Limit price is required for take profit limit orders',
          );
        }

        orderParams = getTriggerLimitOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: takeProfitDirection,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition,
          triggerPrice: new BN(takeProfitPrice * 1e6),
          price: new BN(limitPrice * 1e6),
          reduceOnly: true,
        }) as OrderParams;
      }

      // Place the order directly on-chain
      const txSig = await this.driftClient.placePerpOrder(orderParams);
      console.log(`Take profit order placed successfully. TxSig: ${txSig}`);

      return txSig;
    } catch (error) {
      console.error('Error placing take profit order:', error);
      throw error;
    }
  }

  /**
   * Place both stop loss and take profit orders for a position
   * @param marketIndex - The market index to trade
   * @param amount - The base asset amount to trade
   * @param stopLossPrice - The stop loss trigger price (optional)
   * @param takeProfitPrice - The take profit trigger price (optional)
   * @param orderType - 'market' for trigger market orders, 'limit' for trigger limit orders
   * @returns Object containing transaction signatures for placed orders
   */
  public async placeStopLossAndTakeProfit(
    marketIndex: number,
    amount: number,
    stopLossPrice?: number,
    takeProfitPrice?: number,
    orderType: 'market' | 'limit' = 'market',
  ): Promise<{
    stopLossSignature?: string;
    takeProfitSignature?: string;
  }> {
    const results: {
      stopLossSignature?: string;
      takeProfitSignature?: string;
    } = {};

    try {
      // Place orders concurrently if both prices are provided
      const promises: Promise<any>[] = [];

      if (stopLossPrice) {
        promises.push(
          this.placeStopLoss(marketIndex, amount, stopLossPrice, orderType)
            .then(sig => ({ type: 'stopLoss', signature: sig }))
            .catch(error => ({ type: 'stopLoss', error })),
        );
      }

      if (takeProfitPrice) {
        promises.push(
          this.placeTakeProfit(marketIndex, amount, takeProfitPrice, orderType)
            .then(sig => ({ type: 'takeProfit', signature: sig }))
            .catch(error => ({ type: 'takeProfit', error })),
        );
      }

      if (promises.length === 0) {
        throw new Error(
          'Either stop loss price or take profit price must be provided',
        );
      }

      const outcomes = await Promise.all(promises);

      // Process results
      for (const outcome of outcomes) {
        if (outcome.error) {
          console.error(`Error placing ${outcome.type} order:`, outcome.error);
          throw outcome.error;
        } else {
          if (outcome.type === 'stopLoss') {
            results.stopLossSignature = outcome.signature;
          } else if (outcome.type === 'takeProfit') {
            results.takeProfitSignature = outcome.signature;
          }
        }
      }

      console.log('Successfully placed trigger orders:', results);
      return results;
    } catch (error) {
      console.error('Error placing stop loss and take profit orders:', error);
      throw error;
    }
  }

  public async getMarketTrades(
    symbol: string,
    options?: {
      year?: number;
      month?: number;
      day?: number;
      limit?: number;
    },
  ): Promise<any> {
    try {
      let url = `${DATA_API_URL}/market/${symbol}/trades`;

      // Add date path if provided
      if (options?.year && options?.month && options?.day) {
        url += `/${options.year}/${options.month}/${options.day}`;
      }

      // Add query parameters if provided
      const queryParams = new URLSearchParams();
      if (options?.limit) {
        queryParams.append('limit', options.limit.toString());
      }

      if (queryParams.toString()) {
        url += `?${queryParams.toString()}`;
      }

      const response = await axios.get(url);
      return response.data;
    } catch (error) {
      console.error(`Error fetching trades for ${symbol}:`, error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }

  /**
   * Convenience method to get the last 20 trades for a market
   * @param symbol - The market symbol (e.g., 'SOL-PERP', 'BTC-PERP')
   * @returns Promise with the last 20 trades data
   */
  public async getLastMarketTrades(symbol: string): Promise<any> {
    return this.getMarketTrades(symbol, { limit: 20 });
  }

  /**
   * Get market candle data from Drift API
   * @param symbol - The market symbol (e.g., 'SOL-PERP', 'BTC-PERP')
   * @param resolution - The candle resolution in minutes (e.g., 1, 5, 15, 60, 240, 1440)
   * @param options - Optional parameters including limit, start time, end time
   * @returns Promise with candle data
   */
  public async getMarketCandles(
    symbol: string,
    resolution: number,
    options?: {
      limit?: number;
      startTime?: number;
      endTime?: number;
    },
  ): Promise<any> {
    try {
      let url = `${DATA_API_URL}/market/${symbol}/candles/${resolution}`;

      // Add query parameters if provided
      const queryParams = new URLSearchParams();
      if (options?.limit) {
        queryParams.append('limit', options.limit.toString());
      }
      if (options?.startTime) {
        queryParams.append('startTime', options.startTime.toString());
      }
      if (options?.endTime) {
        queryParams.append('endTime', options.endTime.toString());
      }

      if (queryParams.toString()) {
        url += `?${queryParams.toString()}`;
      }

      console.log(`Fetching candles from URL: ${url}`);
      const response = await axios.get(url);

      // Extract the records array from the API response
      if (response.data && response.data.success && response.data.records) {
        console.log(
          `✅ API returned ${response.data.records.length} candle records`,
        );
        return response.data.records;
      } else {
        console.warn('Unexpected API response format:', response.data);
        return [];
      }
    } catch (error) {
      console.error(
        `Error fetching candles for ${symbol} with resolution ${resolution}:`,
        error,
      );
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }

  /**
   * Convenience method to get recent candles for a market
   * @param symbol - The market symbol (e.g., 'SOL-PERP', 'BTC-PERP')
   * @param resolution - The candle resolution in minutes (default: 1)
   * @param limit - Number of candles to fetch (default: 15)
   * @returns Promise with candle data
   */
  public async getRecentMarketCandles(
    symbol: string,
    resolution: number = 1,
    limit: number = 15,
  ): Promise<any> {
    return this.getMarketCandles(symbol, resolution, { limit });
  }

  public async getFundingRates(
    symbol: string,
    year?: number,
    month?: number,
    day?: number,
  ): Promise<any> {
    try {
      let url = `${DATA_API_URL}/market/${symbol}/fundingRates`;
      if (year && month && day) {
        url += `/${year}/${month}/${day}`;
      }
      const response = await axios.get(url);
      return response.data;
    } catch (error) {
      console.error(`Error fetching funding rates for ${symbol}:`, error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }
  public async getOpenInterest(): Promise<any> {
    try {
      const response = await axios.get(`${DATA_API_URL}/amm/openInterest`);
      return response.data;
    } catch (error) {
      console.error('Error fetching open interest:', error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }

  public async getPerpMarkets(): Promise<DriftMarket[]> {
    try {
      const response = await axios.get<{ contracts: DriftMarket[] }>(
        `${DATA_API_URL}/contracts`,
      );
      return response.data.contracts;
    } catch (error) {
      console.error('Error fetching perp markets:', error);
      return [];
    }
  }

  public async getOraclePrice(): Promise<any> {
    try {
      const response = await axios.get(`${DATA_API_URL}/amm/oraclePrice`);
      return response.data;
    } catch (error) {
      console.error('Error fetching oracle price:', error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }

  public async getUserTradesFromApi(
    symbol?: string,
    year?: number,
    month?: number,
  ): Promise<any> {
    try {
      const accountId = this.wallet.publicKey.toBase58();
      let url = `${DATA_API_URL}/user/${accountId}/trades`;
      if (symbol) {
        url += `/${symbol}`;
      } else if (year && month) {
        url += `/${year}/${month}`;
      }
      const response = await axios.get(url);
      return response.data;
    } catch (error) {
      console.error('Error fetching user trades from API:', error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }

  public async getUserOrdersFromApi(
    marketFilter: 'spot' | 'perp' | 'prediction' = 'perp',
    symbol?: string,
  ): Promise<any> {
    try {
      const accountId = this.getUser().userAccountPublicKey;
      let url = `${DATA_API_URL}/user/${accountId}/orders/${marketFilter}`;
      if (symbol) {
        url += `/${symbol}`;
      }
      console.log(`🌐 API URL: ${url}`);
      const response = await axios.get(url);
      console.log(`📊 Raw API response:`, response.data);
      console.log('order', this.getOpenOrders());
      return response.data;
    } catch (error) {
      console.error('Error fetching user orders from API:', error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }

  public async getOrderActionsFromApi(orderId: string): Promise<any> {
    try {
      const accountId = this.wallet.publicKey.toBase58();
      const url = `${DATA_API_URL}/user/${accountId}/orders/${orderId}/actions`;
      const response = await axios.get(url);
      return response.data;
    } catch (error) {
      console.error(`Error fetching order actions for ${orderId}:`, error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }

  public async getUserFundingPaymentsFromApi(
    year?: number,
    month?: number,
  ): Promise<any> {
    try {
      const accountId = this.wallet.publicKey.toBase58();
      let url = `${DATA_API_URL}/user/${accountId}/fundingPayments`;
      if (year && month) {
        url += `/${year}/${month}`;
      }
      const response = await axios.get(url);
      return response.data;
    } catch (error) {
      console.error('Error fetching user funding payments from API:', error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }

  // public async getSpotPositionInfo(
  //   spotMarketIndex: number,
  // ): Promise<(SpotPosition & { balanceType: 'deposit' | 'borrow' }) | null> {
  //   if (!this.isInitialized) {
  //     throw new Error('DriftService not initialized. Call init() first.');
  //   }
  //   const user = this.getUser();
  //   if (!(await user.exists())) {
  //     throw new Error("User account doesn't exist.");
  //   }
  //   const spotPosition = user.getSpotPosition(spotMarketIndex);

  //   if (!spotPosition || spotPosition.scaledBalance.isZero()) {
  //     return null;
  //   }

  //   return {
  //     ...spotPosition,
  //     balanceType: isVariant(spotPosition.balanceType, 'deposit')
  //       ? 'deposit'
  //       : 'borrow',
  //   };
  // }

  public async getPerpPosition(
    marketIndex: number,
  ): Promise<PerpPosition | undefined> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getPerpPosition(marketIndex);
  }

  public async getOrder(orderId: number): Promise<Order | undefined> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getOrder(orderId);
  }

  public async getOrderByUserOrderId(
    userOrderId: number,
  ): Promise<Order | undefined> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getOrderByUserOrderId(userOrderId);
  }

  public async getOpenOrders(): Promise<Order[]> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getOpenOrders();
  }

  public async getUnrealizedPerpPnl(marketIndex?: number): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    // false to exclude funding PNL
    return user.getUnrealizedPNL(false, marketIndex);
  }

  public async getUnrealizedFundingPnl(marketIndex?: number): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getUnrealizedFundingPNL(marketIndex);
  }

  public async getTotalCollateral(): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    try {
      const user = this.getUser();
      if (!(await user.exists())) {
        return new BN(0);
      }
      return user.getTotalCollateral();
    } catch (error) {
      // If user doesn't exist, return 0
      console.log('User account does not exist, returning 0 balance');
      return new BN(0);
    }
  }

  public async getMarginRequirement(): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getInitialMarginRequirement();
  }

  public async getFreeCollateral(): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getFreeCollateral();
  }

  public async getLeverage(): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getLeverage();
  }

  /**
   * Calculate liquidation price for a specific perp position
   * This uses Drift's internal margin calculations for accuracy
   * @param marketIndex - The market index of the position
   * @returns Promise with liquidation price in USD, or null if position doesn't exist
   */
  public async getLiquidationPrice(
    marketIndex: number,
  ): Promise<number | null> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }

    try {
      // Get the specific position
      const position = user.getPerpPosition(marketIndex);
      if (!position || position.baseAssetAmount.isZero()) {
        return null; // No position exists
      }

      // Get market account for this position
      const perpMarket = this.getPerpMarketAccount(marketIndex);
      if (!perpMarket) {
        console.warn(`No perp market found for index ${marketIndex}`);
        return null;
      }

      // Get current oracle price
      const oracleInfo =
        this.driftClient.getOracleDataForPerpMarket(marketIndex);
      if (!oracleInfo?.price) {
        console.warn(`No oracle price found for market ${marketIndex}`);
        return null;
      }

      const currentPrice = oracleInfo.price.toNumber() / 1e6;
      const baseAssetAmount = position.baseAssetAmount.toNumber() / 1e9;
      const isLong = baseAssetAmount > 0;

      console.log(
        `🔍 Calculating liquidation price for market ${marketIndex}:`,
        {
          currentPrice,
          baseAssetAmount,
          isLong,
          quoteAssetAmount: position.quoteAssetAmount.toNumber() / 1e6,
        },
      );

      // Get user's margin requirements and collateral
      const [
        totalCollateral,
        marginRequirement,
        freeCollateral,
        unrealizedPnl,
      ] = await Promise.all([
        user.getTotalCollateral(),
        user.getMaintenanceMarginRequirement(), // Use maintenance margin for liquidation
        user.getFreeCollateral(),
        user.getUnrealizedPNL(false, marketIndex), // Get PnL for this specific position
      ]);

      const totalCollateralUsd = totalCollateral.toNumber() / 1e6;
      const marginReqUsd = marginRequirement.toNumber() / 1e6;
      const freeCollateralUsd = freeCollateral.toNumber() / 1e6;
      const unrealizedPnlUsd = unrealizedPnl.toNumber() / 1e6;

      console.log(`📊 Margin calculation data:`, {
        totalCollateralUsd,
        marginReqUsd,
        freeCollateralUsd,
        unrealizedPnlUsd,
      });

      // Use Drift's maintenance margin ratio from the market
      // This is typically stored in the market account
      // Handle different possible types for marginRatioMaintenance
      let maintenanceMarginRatio: number;
      try {
        // Try to get the maintenance margin ratio from the market
        const marginRatio = (perpMarket as any).marginRatioMaintenance;
        if (typeof marginRatio === 'number') {
          maintenanceMarginRatio = marginRatio / 10000; // Convert from basis points
        } else if (marginRatio && typeof marginRatio.toNumber === 'function') {
          maintenanceMarginRatio = marginRatio.toNumber() / 10000; // Convert from basis points
        } else {
          // Default to 3% if we can't get the market-specific ratio
          maintenanceMarginRatio = 0.03;
          console.warn(
            `Could not get maintenance margin ratio for market ${marketIndex}, using default 3%`,
          );
        }
      } catch (error) {
        // Default to 3% if we can't get the market-specific ratio
        maintenanceMarginRatio = 0.03;
        console.warn(
          `Error getting maintenance margin ratio for market ${marketIndex}, using default 3%`,
        );
      }

      console.log(
        `📈 Market margin ratio: ${maintenanceMarginRatio} (${maintenanceMarginRatio * 100
        }%)`,
      );

      // Calculate liquidation price using the proper margin requirements
      // At liquidation: Total Collateral = Maintenance Margin Requirement
      // We need to find the price where this equation holds

      const positionNotional = Math.abs(baseAssetAmount) * currentPrice;
      const entryPrice =
        Math.abs(position.quoteAssetAmount.toNumber() / 1e6) /
        Math.abs(baseAssetAmount);

      // For liquidation calculation, we need to account for:
      // 1. The position's notional value at liquidation price
      // 2. The unrealized PnL at that price
      // 3. Other positions and collateral

      // Simplified but more accurate calculation:
      // liquidationPrice = entryPrice +/- (availableCollateral / positionSize)
      // where availableCollateral is the buffer above maintenance margin

      let liquidationPrice: number;

      if (isLong) {
        // For long positions, liquidation happens when price drops
        // Loss = (entryPrice - liquidationPrice) * positionSize
        // At liquidation: totalCollateral - loss = maintenanceMargin
        const collateralBuffer = totalCollateralUsd - marginReqUsd;
        const maxLoss = Math.max(0, collateralBuffer);
        liquidationPrice = entryPrice - maxLoss / Math.abs(baseAssetAmount);
      } else {
        // For short positions, liquidation happens when price rises
        // Loss = (liquidationPrice - entryPrice) * positionSize
        const collateralBuffer = totalCollateralUsd - marginReqUsd;
        const maxLoss = Math.max(0, collateralBuffer);
        liquidationPrice = entryPrice + maxLoss / Math.abs(baseAssetAmount);
      }

      console.log(
        `🎯 Calculated liquidation price: $${liquidationPrice.toFixed(4)} for ${isLong ? 'LONG' : 'SHORT'
        } position`,
      );
      console.log(
        `📍 Entry price: $${entryPrice.toFixed(
          4,
        )}, Current price: $${currentPrice.toFixed(4)}`,
      );

      // Ensure liquidation price is positive and reasonable
      if (liquidationPrice <= 0 || !isFinite(liquidationPrice)) {
        console.warn(
          `Invalid liquidation price calculated: ${liquidationPrice}`,
        );
        return null;
      }

      return liquidationPrice;
    } catch (error) {
      console.error(
        `Error calculating liquidation price for market ${marketIndex}:`,
        error,
      );
      return null;
    }
  }

  /**
   * Cancel an order by order ID
   * @param orderId - The order ID to cancel
   * @returns Promise with transaction signature
   */
  public async cancelOrder(orderId: number): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }

    try {
      console.log(`Cancelling order with ID: ${orderId}`);
      const txSig = await this.driftClient.cancelOrder(orderId);
      console.log(`Order ${orderId} cancelled successfully. TxSig: ${txSig}`);
      return txSig;
    } catch (error) {
      console.error(`Error cancelling order ${orderId}:`, error);
      throw error;
    }
  }

  /**
   * Close a perpetual position by placing a market order in the opposite direction
   * @param marketIndex - The market index of the position to close
   * @returns Promise with the response from Swift API or transaction signature
   */
  public async closePosition(marketIndex: number): Promise<any> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }

    try {
      // Get the current position
      const position = await this.getPerpPosition(marketIndex);
      if (!position || position.baseAssetAmount.isZero()) {
        throw new Error(
          `No open position found for market index ${marketIndex}`,
        );
      }

      // Determine the opposite direction and position size
      const isLong = position.baseAssetAmount.gt(new BN(0));
      const oppositeDirection = isLong
        ? PositionDirection.SHORT
        : PositionDirection.LONG;

      // Get position size in base precision and convert to human readable amount
      const positionSizeBase = position.baseAssetAmount.abs();

      // Convert from base precision to human readable amount using Drift's precision constants
      // Base precision is typically 1e9 for most perp markets
      const positionSizeNumber = positionSizeBase.toNumber() / 1e9;

      console.log(
        `Closing ${isLong ? 'LONG' : 'SHORT'
        } position of size ${positionSizeNumber} on market ${marketIndex}`,
      );
      console.log(
        `Placing ${oppositeDirection} market order to close position`,
      );

      // Place a market order in the opposite direction to close the position
      const result = await this.placeSwiftMarketOrder(
        marketIndex,
        oppositeDirection,
        positionSizeNumber,
      );

      console.log(`Position close order placed successfully`);
      return result;
    } catch (error) {
      console.error(`Error closing position for market ${marketIndex}:`, error);
      throw error;
    }
  }
}
