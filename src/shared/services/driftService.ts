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
} from '@drift-labs/sdk';
import { getAssociatedTokenAddress } from '@solana/spl-token';
import { Connection } from '@solana/web3.js';
import axios from 'axios';
import { DriftMarket } from '../types/drift';

const SWIFT_API_URL = 'https://swift.drift.trade/v1/orders';
const DATA_API_URL = 'https://data.api.drift.trade';

export class DriftService {
  private driftClient: DriftClient;
  private connection: Connection;
  private wallet: Wallet;
  private isInitialized = false;

  constructor(connection: Connection, wallet: Wallet) {
    this.connection = connection;
    this.wallet = wallet;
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
    await this.driftClient.subscribe();
    this.isInitialized = true;
    console.log('DriftService initialized and subscribed.');
    return this.isInitialized;
  }

  public getDriftClient(): DriftClient {
    return this.driftClient;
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
    return this.driftClient.getUser().exists();
  }

  public async initializeUserAccount(): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const [txSig] = await this.driftClient.initializeUserAccount();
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

    const spotMarket = this.driftClient.getSpotMarketAccount(spotMarketIndex);
    if (!spotMarket) {
      throw new Error(`Spot market with index ${spotMarketIndex} not found.`);
    }

    const amountBN = new BN(amount * 10 ** spotMarket.decimals);

    const userTokenAccount = await getAssociatedTokenAddress(
      spotMarket.mint,
      this.wallet.publicKey,
    );

    const txSig = await this.driftClient.deposit(
      amountBN,
      spotMarketIndex,
      userTokenAccount,
    );
    return txSig;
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

    const txSig = await this.driftClient.withdraw(
      amountBN,
      spotMarketIndex,
      userTokenAccount,
    );
    return txSig;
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

      // 1. Define Order an
      const oracleInfo =
        this.driftClient.getOracleDataForPerpMarket(marketIndex);

      // Define auction prices
      const highPrice = oracleInfo.price.muln(101).divn(100); // 1% above oracle
      const lowPrice = oracleInfo.price.muln(99).divn(100); // 1% below oracle

      const orderParams: Partial<OrderParams> = getMarketOrderParams({
        marketIndex,
        marketType: MarketType.PERP,
        direction,
        baseAssetAmount: new BN(amount * 1e9), // example amount in base asset units
        auctionStartPrice: isVariant(direction, 'long') ? lowPrice : highPrice,
        auctionEndPrice: isVariant(direction, 'long') ? highPrice : lowPrice,
        auctionDuration: 50, // 50 seconds auction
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

      const { orderParams: signedOrderParams, signature } =
        await this.driftClient.signSignedMsgOrderParamsMessage(orderMessage);
      
      const messageB64 = Buffer.from(signedOrderParams as any).toString('base64');
      const signatureB64 = Buffer.from(signature).toString('base64');

      // 3. Submit to Swift API
      const response = await axios.post(
        SWIFT_API_URL,
        {
          market_index: marketIndex,
          market_type: 'perp',
          message: messageB64,
          signature: signatureB64,
          taker_pubkey: this.wallet.publicKey.toBase58(),
        },
        {
          headers: { 'Content-Type': 'application/json' },
        },
      );

      console.log('Order response:', response.data);
      return response.data;
    } catch (error) {
      console.error('Error placing swift market order:', error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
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
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getTotalCollateral();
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
