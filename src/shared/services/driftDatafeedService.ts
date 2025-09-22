// Drift WebSocket datafeed service for TradingView
export interface DriftCandle {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

export interface DriftTrade {
    timestamp: number;
    price: number;
    size: number;
    side: 'buy' | 'sell';
}

export interface DriftWebSocketMessage {
    type: 'init' | 'candle' | 'trade' | 'error';
    symbol?: string;
    resolution?: string;
    candle?: DriftCandle;
    trades?: DriftTrade[];
    error?: string;
}

// Drift API response interfaces
export interface DriftOHLCRecord {
    ts: number;
    fillOpen: number;
    fillHigh: number;
    fillClose: number;
    fillLow: number;
    oracleOpen: number;
    oracleHigh: number;
    oracleClose: number;
    oracleLow: number;
    quoteVolume: number;
    baseVolume: number;
}

export interface DriftCandlesResponse {
    success: boolean;
    records: DriftOHLCRecord[];
}

export class DriftDatafeedService {
    private ws: WebSocket | null = null;
    private subscribers: Map<string, any> = new Map();
    private symbolCache: Map<string, any> = new Map();
    private candleCache: Map<string, DriftCandle[]> = new Map();
    private onRealtimeCallback: any = null;
    private currentSymbol: string | null = null;
    private currentResolution: string | null = null;
    private reconnectAttempts: number = 0;
    private maxReconnectAttempts: number = 3;
    private reconnectDelay: number = 5000;
    private isConnecting: boolean = false;
    private shouldConnect: boolean = true;
    private connectionTimeout: NodeJS.Timeout | null = null;
    private apiBaseUrl: string = 'https://data.api.drift.trade';

    constructor(private websocketUrl: string = 'wss://data.api.drift.trade/ws') {
        console.log('DriftDatafeedService: Initializing service');
        // Don't auto-connect on construction to prevent immediate connection attempts
        // Connection will be initiated when needed
    }

    private connect() {
        if (this.isConnecting || !this.shouldConnect || this.ws?.readyState === WebSocket.OPEN) {
            return;
        }

        this.isConnecting = true;

        try {
            console.log('DriftDatafeedService: Attempting to connect to:', this.websocketUrl);
            
            // Clear any existing connection timeout
            if (this.connectionTimeout) {
                clearTimeout(this.connectionTimeout);
            }

            this.ws = new WebSocket(this.websocketUrl);
            
            // Set a connection timeout
            this.connectionTimeout = setTimeout(() => {
                if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
                    console.log('DriftDatafeedService: Connection timeout, closing WebSocket');
                    this.ws.close();
                }
            }, 10000); // 10 second timeout

            this.ws.onopen = () => {
                console.log('DriftDatafeedService: Connected successfully');
                this.reconnectAttempts = 0;
                this.isConnecting = false;
                
                if (this.connectionTimeout) {
                    clearTimeout(this.connectionTimeout);
                    this.connectionTimeout = null;
                }
            };

            this.ws.onmessage = (event) => {
                try {
                    const message: DriftWebSocketMessage = JSON.parse(event.data);
                    this.handleMessage(message);
                } catch (error) {
                    console.error('DriftDatafeedService: Error parsing message:', error);
                }
            };

            this.ws.onclose = (event) => {
                console.log('DriftDatafeedService: Connection closed:', event.code, event.reason);
                this.isConnecting = false;
                
                if (this.connectionTimeout) {
                    clearTimeout(this.connectionTimeout);
                    this.connectionTimeout = null;
                }

                // Only attempt reconnection if we should still connect and haven't exceeded max attempts
                if (this.shouldConnect) {
                    this.attemptReconnect();
                }
            };

            this.ws.onerror = (error) => {
                console.error('DriftDatafeedService: WebSocket error:', error);
                this.isConnecting = false;
            };
        } catch (error) {
            console.error('DriftDatafeedService: Error creating WebSocket:', error);
            this.isConnecting = false;
            this.attemptReconnect();
        }
    }

    private attemptReconnect() {
        if (!this.shouldConnect || this.reconnectAttempts >= this.maxReconnectAttempts) {
            if (this.reconnectAttempts >= this.maxReconnectAttempts) {
                console.log('DriftDatafeedService: Max reconnection attempts reached. Switching to demo mode.');
            }
            return;
        }

        this.reconnectAttempts++;
        console.log(`DriftDatafeedService: Scheduling reconnection attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${this.reconnectDelay}ms`);
        
        setTimeout(() => {
            if (this.shouldConnect) {
                this.connect();
            }
        }, this.reconnectDelay);
    }

    private handleMessage(message: DriftWebSocketMessage) {
        switch (message.type) {
            case 'init':
                console.log('DriftDatafeedService: Initialized for:', message.symbol);
                if (message.candle) {
                    this.addCandle(message.symbol!, message.resolution!, message.candle);
                }
                break;

            case 'candle':
                if (message.candle && message.symbol && message.resolution) {
                    this.addCandle(message.symbol, message.resolution, message.candle);
                    
                    // Send real-time update if this is for current subscription
                    if (this.onRealtimeCallback && 
                        message.symbol === this.currentSymbol && 
                        message.resolution === this.currentResolution) {
                        this.onRealtimeCallback(message.candle);
                    }
                }
                break;

            case 'trade':
                // Handle individual trades if needed
                console.log('DriftDatafeedService: Received trade data:', message.trades);
                break;

            case 'error':
                console.error('DriftDatafeedService: Server error:', message.error);
                break;
        }
    }

    private addCandle(symbol: string, resolution: string, candle: DriftCandle) {
        const key = `${symbol}_${resolution}`;
        if (!this.candleCache.has(key)) {
            this.candleCache.set(key, []);
        }
        
        const candles = this.candleCache.get(key)!;
        
        // Replace last candle if it's the same timestamp, otherwise add new
        if (candles.length > 0 && candles[candles.length - 1].time === candle.time) {
            candles[candles.length - 1] = candle;
        } else {
            candles.push(candle);
        }
        
        // Keep only last 1000 candles
        if (candles.length > 1000) {
            candles.splice(0, candles.length - 1000);
        }
    }

    private subscribe(symbol: string, resolution: string) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            const message = {
                type: 'subscribe',
                symbol: symbol,
                resolution: resolution
            };
            this.ws.send(JSON.stringify(message));
            console.log('DriftDatafeedService: Subscribed to:', message);
        } else {
            console.warn('DriftDatafeedService: Cannot subscribe, WebSocket not connected');
            // Try to connect if not already attempting
            if (!this.isConnecting) {
                this.connect();
            }
        }
    }

    private unsubscribe(symbol: string, resolution: string) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            const message = {
                type: 'unsubscribe',
                symbol: symbol,
                resolution: resolution
            };
            this.ws.send(JSON.stringify(message));
            console.log('DriftDatafeedService: Unsubscribed from:', message);
        }
    }

    // TradingView datafeed interface methods
    onReady(callback: any) {
        console.log('DriftDatafeedService: onReady called');
        setTimeout(() => {
            callback({
                exchanges: [
                    { value: 'DRIFT', name: 'Drift Protocol', desc: 'Drift Protocol' }
                ],
                symbols_types: [
                    { name: 'crypto', value: 'crypto' }
                ],
                supported_resolutions: ['1', '5', '15', '30', '60', '240', '1D'],
                supports_search: true,
                supports_group_request: false,
                supports_marks: false,
                supports_timescale_marks: false,
                supports_time: true
            });
        }, 0);
    }

    searchSymbols(userInput: string, exchange: string, symbolType: string, onResultReadyCallback: any) {
        console.log('DriftDatafeedService: searchSymbols called with:', userInput);
        
        // Common Drift perp markets
        const symbols = [
            {
                symbol: 'SOL-PERP',
                full_name: 'DRIFT:SOL-PERP',
                description: 'Solana Perpetual',
                exchange: 'DRIFT',
                ticker: 'SOL-PERP',
                type: 'crypto'
            },
            {
                symbol: 'BTC-PERP',
                full_name: 'DRIFT:BTC-PERP',
                description: 'Bitcoin Perpetual',
                exchange: 'DRIFT',
                ticker: 'BTC-PERP',
                type: 'crypto'
            },
            {
                symbol: 'ETH-PERP',
                full_name: 'DRIFT:ETH-PERP',
                description: 'Ethereum Perpetual',
                exchange: 'DRIFT',
                ticker: 'ETH-PERP',
                type: 'crypto'
            },
            {
                symbol: 'BONK-PERP',
                full_name: 'DRIFT:BONK-PERP',
                description: 'Bonk Perpetual',
                exchange: 'DRIFT',
                ticker: 'BONK-PERP',
                type: 'crypto'
            },
            {
                symbol: 'WIF-PERP',
                full_name: 'DRIFT:WIF-PERP',
                description: 'Dogwifhat Perpetual',
                exchange: 'DRIFT',
                ticker: 'WIF-PERP',
                type: 'crypto'
            },
            {
                symbol: 'JUP-PERP',
                full_name: 'DRIFT:JUP-PERP',
                description: 'Jupiter Perpetual',
                exchange: 'DRIFT',
                ticker: 'JUP-PERP',
                type: 'crypto'
            }
        ];
        
        const filteredSymbols = symbols.filter(s => 
            s.description.toLowerCase().includes(userInput.toLowerCase()) ||
            s.symbol.toLowerCase().includes(userInput.toLowerCase())
        );
        
        onResultReadyCallback(filteredSymbols);
    }

    resolveSymbol(symbolName: string, onSymbolResolvedCallback: any, onResolveErrorCallback: any) {
        console.log('DriftDatafeedService: resolveSymbol called with:', symbolName);
        
        try {
            // Extract symbol from full name like "DRIFT:SOL-PERP"
            const symbol = symbolName.includes(':') ? symbolName.split(':')[1] : symbolName;
            
            const symbolInfo = {
                name: symbolName,
                ticker: symbol,
                description: `${symbol} Drift Perpetual`,
                type: 'crypto',
                session: '24x7',
                timezone: 'Etc/UTC',
                exchange: 'DRIFT',
                listed_exchange: 'DRIFT',
                format: 'price',
                pricescale: 100,
                minmov: 1,
                has_intraday: true,
                has_daily: true,
                has_weekly_and_monthly: false,
                supported_resolutions: ['1', '5', '15', '30', '60', '240', '1D'],
                volume_precision: 2,
                data_status: 'streaming'
            };
            
            this.symbolCache.set(symbolName, symbolInfo);
            console.log('DriftDatafeedService: Symbol resolved:', symbolInfo);
            setTimeout(() => onSymbolResolvedCallback(symbolInfo), 0);
        } catch (error) {
            console.error('DriftDatafeedService: Error resolving symbol:', error);
            onResolveErrorCallback('Failed to resolve symbol');
        }
    }

    // Fetch historical data from Drift API
    private async fetchHistoricalData(symbol: string, resolution: string, from: number, to: number): Promise<DriftCandle[]> {
        try {
            // Extract the actual symbol from formats like "DRIFT:SOL-PERP" or just "SOL-PERP"
            const actualSymbol = symbol.includes(':') ? symbol.split(':')[1] : symbol;
            
            // Convert resolution to Drift API format
            const resolutionMap: Record<string, string> = {
                '1': '1',
                '5': '5',
                '15': '15',
                '30': '30',
                '60': '60',
                '240': '240',
                '1D': 'D',
                '1W': 'W',
            };
            
            const driftResolution = resolutionMap[resolution] || '1';
            
            // Convert from seconds to milliseconds for JavaScript Date, then back to seconds for API
            // TradingView provides 'from' and 'to' in seconds since epoch
            const fromSeconds = Math.floor(from); // Ensure it's an integer
            const toSeconds = Math.floor(to); // Ensure it's an integer
            
            // For Drift API: startTs should be the NEWER timestamp, endTs should be the OLDER timestamp
            const startTs = Math.max(fromSeconds, toSeconds); // Newer timestamp
            const endTs = Math.min(fromSeconds, toSeconds);   // Older timestamp
            
            // Use a reasonable current timestamp if system clock is wrong
            // Use January 16, 2025 as a fallback current time
            const reasonableNow = 1737049768; // Jan 16, 2025
            const systemNow = Math.floor(Date.now() / 1000);
            const currentTime = systemNow > 1800000000 ? reasonableNow : systemNow; // Use fallback if system time is too far in future
            
            // Validate timestamps are not in the future relative to reasonable time
            const validatedStartTs = Math.min(startTs, currentTime);
            const validatedEndTs = Math.min(endTs, currentTime - 60); // Ensure at least 1 minute range
            
            console.log(`Fetching Drift data for ${actualSymbol}:`, {
                resolution: driftResolution,
                startTs: validatedStartTs,
                endTs: validatedEndTs,
                startDate: new Date(validatedStartTs * 1000).toISOString(),
                endDate: new Date(validatedEndTs * 1000).toISOString(),
                systemTime: new Date(systemNow * 1000).toISOString(),
                fallbackTime: new Date(reasonableNow * 1000).toISOString()
            });
            
            const url = `https://data.api.drift.trade/market/${actualSymbol}/candles/${driftResolution}?startTs=${validatedStartTs}&endTs=${validatedEndTs}&limit=1000`;
            console.log('Drift API URL:', url);
            
            const response = await fetch(url);
            
            if (!response.ok) {
                const errorText = await response.text();
                console.error(`Drift API error (${response.status}):`, errorText);
                throw new Error(`Drift API error: ${response.status} - ${errorText}`);
            }
            
            const apiResponse = await response.json();
            
            // Handle the correct API response format: {success: true, records: [...]}
            if (!apiResponse || !apiResponse.success || !Array.isArray(apiResponse.records)) {
                console.error('Invalid Drift API response format:', apiResponse);
                return [];
            }
            
            const data = apiResponse.records;
            console.log(`Fetched ${data.length} candles from Drift API`);
            
            // Convert Drift API response to TradingView format
            const candles: DriftCandle[] = data.map((record: any) => {
                // Use fill prices if available, otherwise use oracle prices
                const open = record.fillOpen > 0 ? record.fillOpen : record.oracleOpen;
                const high = record.fillHigh > 0 ? record.fillHigh : record.oracleHigh;
                const low = record.fillLow > 0 ? record.fillLow : record.oracleLow;
                const close = record.fillClose > 0 ? record.fillClose : record.oracleClose;
                
                return {
                    time: record.ts * 1000, // Convert seconds to milliseconds
                    open: open || 0,
                    high: high || 0,
                    low: low || 0,
                    close: close || 0,
                    volume: record.quoteVolume || 0
                };
            });
            
            // Sort by time to ensure correct order
            candles.sort((a, b) => a.time - b.time);
            
            console.log(`Processed ${candles.length} candles from Drift API`);
            if (candles.length > 0) {
                console.log(`First candle: ${new Date(candles[0].time).toISOString()}, Last candle: ${new Date(candles[candles.length - 1].time).toISOString()}`);
                console.log(`Price range: $${candles[0].close} - $${candles[candles.length - 1].close}`);
            }
            
            // Cache the data
            const key = `${symbol}_${resolution}`;
            this.candleCache.set(key, candles);
            
            return candles;
            
        } catch (error) {
            console.error('Error fetching historical data from Drift:', error);
            return [];
        }
    }

    async getBars(symbolInfo: any, resolution: string, periodParams: any, onHistoryCallback: any, onErrorCallback: any) {
        try {
            console.log('DriftDatafeedService: getBars called for:', symbolInfo.name, 'resolution:', resolution);
            
            const symbol = symbolInfo.ticker || symbolInfo.name;
            const { from, to, firstDataRequest } = periodParams;
            
            // First, try to fetch real data from Drift API
            const historicalData = await this.fetchHistoricalData(symbol, resolution, from, to);
            
            if (historicalData.length > 0) {
                console.log(`DriftDatafeedService: Returning ${historicalData.length} bars from API`);
                onHistoryCallback(historicalData, { noData: false });
                
                // Subscribe for real-time updates if WebSocket is available
                if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
                    this.connect();
                }
                this.subscribe(symbol, resolution);
            } else {
                // If no API data, check cache
                const key = `${symbol}_${resolution}`;
                const cachedCandles = this.candleCache.get(key) || [];
                
                if (cachedCandles.length > 0) {
                    const filteredCandles = cachedCandles.filter(candle => 
                        candle.time >= from * 1000 && candle.time <= to * 1000
                    );
                    
                    console.log('DriftDatafeedService: Returning', filteredCandles.length, 'cached bars');
                    onHistoryCallback(filteredCandles, { noData: filteredCandles.length === 0 });
                } else {
                    // No data available
                    console.log('DriftDatafeedService: No data available');
                    onHistoryCallback([], { noData: true });
                }
            }
            
        } catch (error) {
            console.error('DriftDatafeedService: Error in getBars:', error);
            onHistoryCallback([], { noData: true });
        }
    }

    private generateSampleData(symbolInfo: any, resolution: string, periodParams: any) {
        // This method should not be used - we want real data only
        console.warn('DriftDatafeedService: generateSampleData called - this should not happen in production');
        return [];
    }

    subscribeBars(symbolInfo: any, resolution: string, onRealtimeCallback: any, subscribeUID: string) {
        console.log('DriftDatafeedService: subscribeBars called for:', symbolInfo.name);
        
        const symbol = symbolInfo.ticker || symbolInfo.name;
        this.currentSymbol = symbol;
        this.currentResolution = resolution;
        this.onRealtimeCallback = onRealtimeCallback;
        
        // Try to connect if not already connected
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            this.connect();
        }
        
        // Subscribe to Drift WebSocket
        this.subscribe(symbol, resolution);
        
        // Store subscription
        this.subscribers.set(subscribeUID, {
            symbol,
            resolution,
            callback: onRealtimeCallback
        });

        // Start simulated real-time updates as fallback
        this.startSimulatedUpdates(symbolInfo, resolution, onRealtimeCallback, subscribeUID);
    }

    private async startSimulatedUpdates(symbolInfo: any, resolution: string, callback: any, subscribeUID: string) {
        // Clear any existing interval for this subscription
        const intervalKey = `driftInterval_${subscribeUID}`;
        const existingInterval = (globalThis as any)[intervalKey];
        if (existingInterval) {
            clearInterval(existingInterval);
        }

        const symbol = symbolInfo.ticker || symbolInfo.name;
        
        // Function to fetch current price from API
        const fetchCurrentPrice = async () => {
            try {
                const now = Math.floor(Date.now() / 1000);
                const endTs = now - 60; // 1 minute ago
                const startTs = now; // Current time (Drift API expects startTs > endTs)
                const url = `${this.apiBaseUrl}/market/${symbol}/candles/1?startTs=${startTs}&endTs=${endTs}&limit=1`;
                
                const response = await fetch(url);
                if (response.ok) {
                    const data = await response.json();
                    if (data.success && data.records && data.records.length > 0) {
                        const lastRecord = data.records[data.records.length - 1];
                        const close = lastRecord.fillClose > 0 ? lastRecord.fillClose : lastRecord.oracleClose;
                        return close;
                    }
                }
            } catch (error) {
                console.error('DriftDatafeedService: Error fetching current price:', error);
            }
            return null;
        };

        // Get initial price
        const initialPrice = await fetchCurrentPrice();
        if (!initialPrice) {
            console.warn('DriftDatafeedService: Could not fetch initial price for real-time updates');
            return;
        }

        let lastPrice = initialPrice;

        // Poll for real-time updates every 5 seconds
        const interval = setInterval(async () => {
            const currentPrice = await fetchCurrentPrice();
            if (currentPrice) {
                const now = Date.now();
                const priceChange = currentPrice - lastPrice;
                const percentChange = Math.abs(priceChange / lastPrice);
                
                const bar = {
                    time: now,
                    open: lastPrice,
                    high: Math.max(lastPrice, currentPrice) * (1 + percentChange * 0.1),
                    low: Math.min(lastPrice, currentPrice) * (1 - percentChange * 0.1),
                    close: currentPrice,
                    volume: Math.floor(Math.random() * 1000000) // Volume still simulated as we don't have tick data
                };
                
                callback(bar);
                lastPrice = currentPrice;
            }
        }, 5000);
        
        // Store interval for cleanup using unique key
        (globalThis as any)[intervalKey] = interval;
    }

    unsubscribeBars(subscribeUID: string) {
        console.log('DriftDatafeedService: unsubscribeBars called for:', subscribeUID);
        
        const subscription = this.subscribers.get(subscribeUID);
        if (subscription) {
            this.unsubscribe(subscription.symbol, subscription.resolution);
            this.subscribers.delete(subscribeUID);
            
            // Clean up simulated updates using unique key
            const intervalKey = `driftInterval_${subscribeUID}`;
            const interval = (globalThis as any)[intervalKey];
            if (interval) {
                clearInterval(interval);
                delete (globalThis as any)[intervalKey];
            }
            
            if (subscription.symbol === this.currentSymbol) {
                this.onRealtimeCallback = null;
                this.currentSymbol = null;
                this.currentResolution = null;
            }
        }
    }

    disconnect() {
        console.log('DriftDatafeedService: Disconnecting...');
        this.shouldConnect = false;
        
        if (this.connectionTimeout) {
            clearTimeout(this.connectionTimeout);
            this.connectionTimeout = null;
        }

        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
        
        // Clean up all intervals
        Object.keys(globalThis as any).forEach(key => {
            if (key.startsWith('driftInterval_')) {
                clearInterval((globalThis as any)[key]);
                delete (globalThis as any)[key];
            }
        });
        
        this.isConnecting = false;
        this.reconnectAttempts = 0;
    }

    // Utility methods
    isConnected(): boolean {
        return this.ws?.readyState === WebSocket.OPEN;
    }

    getConnectionStatus(): string {
        if (!this.ws) return 'disconnected';
        
        switch (this.ws.readyState) {
            case WebSocket.CONNECTING:
                return 'connecting';
            case WebSocket.OPEN:
                return 'connected';
            case WebSocket.CLOSING:
                return 'closing';
            case WebSocket.CLOSED:
                return 'disconnected';
            default:
                return 'unknown';
        }
    }
}

// Singleton instance
let driftDatafeedInstance: DriftDatafeedService | null = null;

export function getDriftDatafeedInstance(websocketUrl?: string): DriftDatafeedService {
    if (!driftDatafeedInstance) {
        driftDatafeedInstance = new DriftDatafeedService(websocketUrl);
        console.log('DriftDatafeedService: Created new singleton instance');
    } else {
        console.log('DriftDatafeedService: Returning existing singleton instance');
    }
    return driftDatafeedInstance;
}

export function destroyDriftDatafeedInstance() {
    if (driftDatafeedInstance) {
        console.log('DriftDatafeedService: Destroying singleton instance');
        driftDatafeedInstance.disconnect();
        driftDatafeedInstance = null;
    }
} 