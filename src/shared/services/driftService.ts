import {
  BN,
  DriftClient,
  User,
  getMarketOrderParams,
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
} from '@drift-labs/sdk';
import { getAssociatedTokenAddress } from '@solana/spl-token';
import { Connection, Transaction, TransactionInstruction } from '@solana/web3.js';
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

  constructor(connection: Connection, wallet: DriftWallet, standardWallet?: StandardWallet) {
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
  private async signAndSendTransaction(instructions: TransactionInstruction[]): Promise<string> {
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
        }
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

  public async initializeUserAccount(): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    
    // Get the instructions for initializing user account
    const [instructions] = await this.driftClient.getInitializeUserAccountIxs();
    
    // Use TransactionService to sign and send
    const txSig = await this.signAndSendTransaction(instructions);
    
    // Wait for transaction confirmation and refresh user data
    await this.connection.confirmTransaction(txSig, 'confirmed');
    
    // Refresh the user account data in DriftClient
    await this.driftClient.fetchAccounts();
    
    return txSig;
  }

  public async checkAndInitializeUserAccount(): Promise<{
    userExists: boolean;
    txSig?: string;
  }> {
    if (!this.isInitialized) {
        await this.init();
    }
    const userExists = await this.hasUserAccount();
    if (userExists) {
      console.log('Drift user account already exists.');
      return { userExists: true };
    }

    console.log('Drift user account not found, creating one...');
    const txSig = await this.initializeUserAccount();
    console.log(`Initialized user account in transaction: ${txSig}`);
    
    // Double-check that the account is now available
    const userExistsAfterInit = await this.hasUserAccount();
    if (!userExistsAfterInit) {
      console.warn('User account may not be immediately available after initialization');
    }
    
    return { userExists: false, txSig };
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
      (spotPosition) => !spotPosition.scaledBalance.isZero(),
    );
    if (hasSpotBalance) {
      throw new Error(
        'Cannot delete account with funds. Please withdraw all funds first.',
      );
    }

    const hasUnsettledPnl = userAccount.perpPositions.some(
      (perpPosition) => !perpPosition.quoteAssetAmount.isZero(),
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
  ): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists before depositing
    const userExists = await this.hasUserAccount();
    if (!userExists) {
      throw new Error('User account does not exist. Please initialize account first.');
    }

    const spotMarket = this.driftClient.getSpotMarketAccount(spotMarketIndex);
    if (!spotMarket) {
      throw new Error(`Spot market with index ${spotMarketIndex} not found.`);
    }

    const amountBN = new BN(amount * 10 ** spotMarket.decimals);

    const userTokenAccount = await getAssociatedTokenAddress(
      spotMarket.mint,
      this.wallet.publicKey,
    );

    // Get the instructions for deposit
    const instructions = await this.driftClient.getDepositTxnIx(
      amountBN,
      spotMarketIndex,
      userTokenAccount,
    );

    // Use TransactionService to sign and send
    return await this.signAndSendTransaction(instructions);
  }

  public async withdraw(
    amount: number,
    spotMarketIndex: number,
  ): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    const spotMarket = this.driftClient.getSpotMarketAccount(spotMarketIndex);
    if (!spotMarket) {
      throw new Error(`Spot market with index ${spotMarketIndex} not found.`);
    }

    const amountBN = new BN(amount * 10 ** spotMarket.decimals);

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
    return await this.signAndSendTransaction([instruction]);
  }

  public async placeSwiftMarketOrder(
    marketIndex: number,
    direction: PositionDirection,
    amount: number,
  ) {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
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

      const orderMessage = {
        signedMsgOrderParams: orderParams as OrderParams,
        subAccountId: this.driftClient.activeSubAccountId,
        slot: new BN(slot),
        uuid: generateSignedMsgUuid(),
        stopLossOrderParams: null,
        takeProfitOrderParams: null,
      };

      const borshBuf = this.driftClient.encodeSignedMsgOrderParamsMessage(orderMessage);
      const msgToSign = Buffer.from(borshBuf.toString('hex'));
      console.log('Generated order message buffer, length:', borshBuf.length);
        
      const signature = await this.wallet.signMessage(new Uint8Array(msgToSign));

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
      const response = await axios.post(
        SWIFT_API_URL,
        requestPayload,
        {
          headers: { 
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
        },
      );
      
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

  public async getMarketTrades(
    symbol: string,
    year?: number,
    month?: number,
    day?: number,
  ): Promise<any> {
    try {
      let url = `${DATA_API_URL}/market/${symbol}/trades`;
      if (year && month && day) {
        url += `/${year}/${month}/${day}`;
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
    marketFilter: 'open' | 'filled' | 'all' = 'open',
    symbol?: string,
  ): Promise<any> {
    try {
      const accountId = this.wallet.publicKey.toBase58();
      let url = `${DATA_API_URL}/user/${accountId}/orders/${marketFilter}`;
      if (symbol) {
        url += `/${symbol}`;
      }
      const response = await axios.get(url);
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
}
