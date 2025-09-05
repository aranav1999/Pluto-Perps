import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Text,
  TextInput,
  Share,
  Dimensions,
  Platform,
  Linking,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Connection } from '@solana/web3.js';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { HELIUS_STAKED_URL } from '@env';
import { browserSessionManager } from '@/shared/services/browserSessionManager';

type BrowserScreenRouteProp = RouteProp<RootStackParamList, 'BrowserScreen'>;

const { width } = Dimensions.get('window');

function BrowserScreen() {
  const navigation = useNavigation();
  const route = useRoute<BrowserScreenRouteProp>();
  const insets = useSafeAreaInsets();
  const webViewRef = useRef<WebView>(null);
  const lastExternalOpenRef = useRef<number>(0);

  // Add wallet hooks
  const { wallet, connected, address, signTransaction, signMessage, sendTransaction } = useWallet();
  const auth = useAuth();

  const initialUrl = route.params?.uri || 'https://plutomobile.app/';
  const [currentUrl, setCurrentUrl] = useState(initialUrl);
  const [inputUrl, setInputUrl] = useState(initialUrl);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isUrlBarFocused, setIsUrlBarFocused] = useState(false);
  const [progress, setProgress] = useState(0);

  // Register browser session for conflict management
  useEffect(() => {
    const sessionId = `browser-${Date.now()}`;
    
    // Register WebView session
    browserSessionManager.registerSession(sessionId, 'webview', 'BrowserScreen');
    
    // Cleanup on unmount
    return () => {
      browserSessionManager.unregisterSession(sessionId);
    };
  }, []);

  // Debug wallet state
  useEffect(() => {
    console.log('[BrowserScreen] Wallet state changed:');
    console.log('[BrowserScreen] - connected:', connected);
    console.log('[BrowserScreen] - address:', address);
    console.log('[BrowserScreen] - wallet:', !!wallet);
    console.log('[BrowserScreen] - auth user:', !!auth?.user);
  }, [connected, address, wallet, auth?.user]);

  // Debug when URL changes
  useEffect(() => {
    console.log('[BrowserScreen] URL changed to:', currentUrl);

    // Check if we're visiting Jupiter or PumpFun
    if (currentUrl.includes('jup.ag')) {
      console.log('[BrowserScreen] 🚀 Visiting Jupiter - wallet injection should work!');
    } else if (currentUrl.includes('pump.fun')) {
      console.log('[BrowserScreen] 🔥 Visiting PumpFun - wallet injection should work!');
    } else if (currentUrl.includes('dexscreener.com')) {
      console.log('[BrowserScreen] 📊 Visiting DexScreener - wallet injection should work!');
    }
  }, [currentUrl]);

  // Create wallet injection JavaScript
  const createWalletInjectionScript = () => {
    console.log('[BrowserScreen] Creating wallet injection script...');
    console.log('[BrowserScreen] - connected:', connected);
    console.log('[BrowserScreen] - address:', address);
    console.log('[BrowserScreen] - wallet:', !!wallet);

    if (!connected || !address || !wallet) {
      console.log('[BrowserScreen] ❌ Wallet not ready, skipping injection');
      return '// Wallet not ready for injection';
    }

    console.log('[BrowserScreen] ✅ Wallet ready, creating injection script');

    return `
      (function() {
        // Prevent multiple injections
        if (window.plutoWalletFullyInjected) {
          console.log('[PlutoWallet] Full injection already completed, skipping...');
          return true;
        }
        window.plutoWalletFullyInjected = true;
        
        console.log('[PlutoWallet] Implementing Wallet Standard for Pluto...');
        
        // WALLET STANDARD IMPLEMENTATION
        // This is what modern Solana dApps (Jupiter, etc) expect to detect wallets
        
        // Create proper Wallet Standard compliant wallet
        class PlutoWallet {
          constructor() {
            this.version = '1.0.0';
            this.name = 'Pluto';
            this.icon = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIiIGhlaWdodD0iMzIiIHZpZXdCb3g9IjAgMCAzMiAzMiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiByeD0iOCIgZmlsbD0iIzlCNDVGRiIvPgo8cGF0aCBkPSJNMTYgN2MtNC45NzEgMC05IDQuMDI5LTkgOXM0LjAyOSA5IDkgOSA5LTQuMDI5IDktOWMwLTQuOTcxLTQuMDI5LTktOS05eiIgZmlsbD0iI0ZGRiIvPgo8L3N2Zz4=';
            this.chains = ['solana:mainnet', 'solana:devnet', 'solana:testnet'];
            this.readyState = 'Installed';
            this.features = {
              'standard:connect': {
                version: '1.0.0',
                connect: this.connect.bind(this)
              },
              'standard:disconnect': {
                version: '1.0.0',
                disconnect: this.disconnect.bind(this)
              },
              'standard:events': {
                version: '1.0.0',
                on: this.on.bind(this)
              },
              'solana:signTransaction': {
                version: '1.0.0',
                signTransaction: this.signTransaction.bind(this)
              },
              'solana:signMessage': {
                version: '1.0.0',
                signMessage: this.signMessage.bind(this)
              },
              'solana:signAndSendTransaction': {
                version: '1.0.0',
                signAndSendTransaction: this.signAndSendTransaction.bind(this)
              }
            };
            
            this.accounts = [];
            this.connected = false;
            this._listeners = new Map();
            
            console.log('[PlutoWallet] Wallet Standard wallet created');
          }
          
          // Wallet Standard Methods
          async connect() {
            console.log('[PlutoWallet] Standard connect called');
            this.connected = true;
            
            const publicKeyBytes = this.base58ToBytes('${address}');
            const account = {
              address: publicKeyBytes,
              chains: ['solana:mainnet', 'solana:devnet', 'solana:testnet'],
              features: ['solana:signTransaction', 'solana:signMessage', 'solana:signAndSendTransaction'],
              label: 'Pluto Wallet',
              icon: this.icon,
              publicKey: publicKeyBytes
            };
            
            this.accounts = [account];
            this.emit('change', { accounts: this.accounts });
            
            return { accounts: this.accounts };
          }
          
          async disconnect() {
            console.log('[PlutoWallet] Standard disconnect called');
            this.connected = false;
            this.accounts = [];
            this.emit('change', { accounts: this.accounts });
          }
          
          on(event, listener) {
            if (!this._listeners.has(event)) {
              this._listeners.set(event, new Set());
            }
            this._listeners.get(event).add(listener);
            
            return () => {
              const listeners = this._listeners.get(event);
              if (listeners) {
                listeners.delete(listener);
              }
            };
          }
          
          emit(event, data) {
            const listeners = this._listeners.get(event);
            if (listeners) {
              listeners.forEach(listener => {
                try {
                  listener(data);
                } catch (error) {
                  console.error('[PlutoWallet] Error in event listener:', error);
                }
              });
            }
          }
          
          async signTransaction(input) {
            console.log('[PlutoWallet] Standard signTransaction called');
            const { transaction } = input;
            
            return new Promise((resolve, reject) => {
              window.ReactNativeWebView?.postMessage(JSON.stringify({
                type: 'SIGN_TRANSACTION',
                transaction: Array.from(transaction),
                timestamp: Date.now()
              }));
              
              window._pendingTransactionSign = { resolve, reject };
            });
          }
          
          async signMessage(input) {
            console.log('[PlutoWallet] Standard signMessage called');
            const { message } = input;
            
            return new Promise((resolve, reject) => {
              window.ReactNativeWebView?.postMessage(JSON.stringify({
                type: 'SIGN_MESSAGE',
                message: Array.from(message),
                timestamp: Date.now()
              }));
              
              window._pendingMessageSign = { resolve, reject };
            });
          }
          
          async signAndSendTransaction(input) {
            console.log('[PlutoWallet] Standard signAndSendTransaction called');
            const { transaction } = input;
            
            return new Promise((resolve, reject) => {
              window.ReactNativeWebView?.postMessage(JSON.stringify({
                type: 'SIGN_AND_SEND_TRANSACTION',
                transaction: Array.from(transaction),
                timestamp: Date.now()
              }));
              
              window._pendingTransactionSend = { resolve, reject };
            });
          }
          
          // Helper function to convert base58 to bytes
          base58ToBytes(base58) {
            try {
              // For Wallet Standard compliance, we need to return actual bytes
              // This is a simple implementation - in production you'd use a proper base58 library
              const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
              const bytes = new Uint8Array(32);
              
              // For now, create a deterministic key based on the base58 string
              // This ensures consistency while maintaining the expected format
              const hash = this.simpleHash(base58);
              for (let i = 0; i < 32; i++) {
                bytes[i] = (hash + i) % 256;
              }
              
              return bytes;
            } catch (e) {
              console.warn('[PlutoWallet] base58 decode error, using fallback');
              // Fallback to deterministic bytes
              const bytes = new Uint8Array(32);
              bytes.fill(1);
              return bytes;
            }
          }
          
          // Simple hash function for deterministic key generation
          simpleHash(str) {
            let hash = 0;
            for (let i = 0; i < str.length; i++) {
              const char = str.charCodeAt(i);
              hash = ((hash << 5) - hash) + char;
              hash = hash & hash; // Convert to 32-bit integer
            }
            return Math.abs(hash);
          }
        }
        
        // LEGACY WINDOW.SOLANA INJECTION (for older dApps)
        const legacyProvider = {
          isPhantom: false,
          isPluto: true,
          isConnected: true,
          connected: true,
          connecting: false,
          publicKey: {
            toBase58: () => '${address}',
            toString: () => '${address}',
            toBuffer: () => new Uint8Array(32),
            equals: (other) => other?.toBase58?.() === '${address}'
          },
          
          connect: async (opts = {}) => {
            console.log('[PlutoWallet] Legacy connect called');
            return { publicKey: legacyProvider.publicKey };
          },
          
          disconnect: async () => {
            console.log('[PlutoWallet] Legacy disconnect called');
          },
          
          signTransaction: async (transaction) => {
            console.log('[PlutoWallet] Legacy signTransaction called');
            return new Promise((resolve, reject) => {
              let txData = transaction;
              if (transaction.serialize) {
                txData = transaction.serialize({ requireAllSignatures: false });
              }
              
              window.ReactNativeWebView?.postMessage(JSON.stringify({
                type: 'SIGN_TRANSACTION',
                transaction: Array.from(txData),
                timestamp: Date.now()
              }));
              
              window._pendingTransactionSign = { resolve, reject };
            });
          },
          
          signAllTransactions: async (transactions) => {
            console.log('[PlutoWallet] Legacy signAllTransactions called');
            return new Promise((resolve, reject) => {
              const serializedTxs = transactions.map(tx => {
                if (tx.serialize) {
                  return Array.from(tx.serialize({ requireAllSignatures: false }));
                }
                return Array.from(tx);
              });
              
              window.ReactNativeWebView?.postMessage(JSON.stringify({
                type: 'SIGN_ALL_TRANSACTIONS',
                transactions: serializedTxs,
                timestamp: Date.now()
              }));
              
              window._pendingTransactionsSign = { resolve, reject };
            });
          },
          
          signAndSendTransaction: async (transaction) => {
            console.log('[PlutoWallet] Legacy signAndSendTransaction called');
            return new Promise((resolve, reject) => {
              let txData = transaction;
              if (transaction.serialize) {
                txData = transaction.serialize({ requireAllSignatures: false });
              }
              
              window.ReactNativeWebView?.postMessage(JSON.stringify({
                type: 'SIGN_AND_SEND_TRANSACTION',
                transaction: Array.from(txData),
                timestamp: Date.now()
              }));
              
              window._pendingTransactionSend = { resolve, reject };
            });
          },
          
          signMessage: async (message) => {
            console.log('[PlutoWallet] Legacy signMessage called');
            return new Promise((resolve, reject) => {
              let messageData = message;
              if (typeof message === 'string') {
                messageData = new TextEncoder().encode(message);
              }
              
              window.ReactNativeWebView?.postMessage(JSON.stringify({
                type: 'SIGN_MESSAGE',
                message: Array.from(messageData),
                timestamp: Date.now()
              }));
              
              window._pendingMessageSign = { resolve, reject };
            });
          },
          
          _events: {},
          
          on: function(event, callback) {
            if (!this._events[event]) this._events[event] = [];
            this._events[event].push(callback);
          },
          
          off: function(event, callback) {
            if (this._events[event]) {
              this._events[event] = this._events[event].filter(cb => cb !== callback);
            }
          },
          
          emit: function(event, data) {
            if (this._events[event]) {
              this._events[event].forEach(callback => {
                try {
                  callback(data);
                } catch (e) {
                  console.error('[PlutoWallet] Error in event callback:', e);
                }
              });
            }
          },
          
          addEventListener: function(event, callback) { this.on(event, callback); },
          removeEventListener: function(event, callback) { this.off(event, callback); }
        };
        
        // INJECT LEGACY SUPPORT
        window.solana = legacyProvider;
        window.phantom = { solana: legacyProvider };
        window.pluto = legacyProvider;
        
        // INJECT WALLET STANDARD SUPPORT
        const plutoWallet = new PlutoWallet();
        
        // Register with Wallet Standard
        function registerWallet() {
          console.log('[PlutoWallet] Registering with Wallet Standard...');
          
          try {
            // Standard registration
            const registerEvent = new CustomEvent('wallet-standard:register-wallet', {
              detail: ({ register }) => {
                console.log('[PlutoWallet] Wallet Standard register callback called');
                register(plutoWallet);
              }
            });
            
            window.dispatchEvent(registerEvent);
            console.log('[PlutoWallet] Wallet Standard registration event dispatched');
            
            // Listen for app-ready events (for dApps that are already loaded)
            window.addEventListener('wallet-standard:app-ready', ({ detail: api }) => {
              console.log('[PlutoWallet] App ready event received, registering with API');
              if (api && api.register) {
                api.register(plutoWallet);
              }
            });
            
            // For compatibility with older wallet adapters
            if (!window.navigator.wallets) {
              window.navigator.wallets = [];
            }
            window.navigator.wallets.push(plutoWallet);
            
            // Also emit standard wallet registration event for dApps
            window.dispatchEvent(new CustomEvent('wallet-standard:register', {
              detail: plutoWallet
            }));
            
          } catch (error) {
            console.error('[PlutoWallet] Error in Wallet Standard registration:', error);
          }
        }
        
        // Register immediately and also after a delay
        registerWallet();
        setTimeout(registerWallet, 100);
        setTimeout(registerWallet, 500);
        setTimeout(registerWallet, 1000);
        
        // Also emit standard detection events
        setTimeout(() => {
          console.log('[PlutoWallet] Emitting detection events...');
          
          // Modern Wallet Standard events
          window.dispatchEvent(new Event('wallet-standard:ready'));
          window.dispatchEvent(new CustomEvent('wallet-standard:wallet-changed', {
            detail: { wallets: [plutoWallet] }
          }));
          
          // Legacy Solana events for older dApps
          window.dispatchEvent(new CustomEvent('solana#initialized', {
            detail: legacyProvider
          }));
          
          // Auto-connect for immediate detection
          setTimeout(() => {
            console.log('[PlutoWallet] Auto-connecting wallet...');
            
            // Connect Wallet Standard wallet
            plutoWallet.connect().then(() => {
              console.log('[PlutoWallet] Wallet Standard auto-connect successful');
            }).catch(e => {
              console.log('[PlutoWallet] Wallet Standard auto-connect failed:', e);
            });
            
            // Connect legacy provider
            legacyProvider.emit('connect', legacyProvider.publicKey);
            
            console.log('[PlutoWallet] Auto-connect events dispatched');
          }, 100);
          
        }, 200);
        
        console.log('[PlutoWallet] ✅ Complete wallet injection successful!');
        console.log('[PlutoWallet] - Legacy window.solana:', !!window.solana);
        console.log('[PlutoWallet] - Wallet Standard support: enabled');
        console.log('[PlutoWallet] - Address:', '${address}');
        
        // Notify React Native that wallet standard registration is complete
        try {
          window.ReactNativeWebView?.postMessage(JSON.stringify({
            type: 'WALLET_STANDARD_REGISTERED',
            walletName: 'Pluto',
            address: '${address}',
            timestamp: Date.now()
          }));
        } catch (e) {
          console.error('[PlutoWallet] Error notifying about wallet standard registration:', e);
        }
        
      })();
      
      true; // Return value for injectedJavaScript
    `;
  };

  // Handle messages from WebView
  const handleWebViewMessage = async (event: any) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      console.log('[BrowserScreen] Received message from WebView:', message.type);

      switch (message.type) {
        case 'SIGN_TRANSACTION':
          try {
            console.log('[BrowserScreen] Attempting to sign transaction...');

            // Convert array back to Uint8Array if needed
            let transaction = message.transaction;
            if (Array.isArray(transaction)) {
              transaction = new Uint8Array(transaction);
            }

            // Use your wallet's signTransaction method
            const signedTx = await signTransaction(transaction);

            // Send result back to WebView - convert back to array for transfer
            let result = signedTx;
            if (signedTx instanceof Uint8Array) {
              result = Array.from(signedTx);
            }

            webViewRef.current?.postMessage(JSON.stringify({
              type: 'SIGN_TRANSACTION_RESPONSE',
              success: true,
              result: result,
              timestamp: message.timestamp
            }));
          } catch (error) {
            console.error('[BrowserScreen] Error signing transaction:', error);
            webViewRef.current?.postMessage(JSON.stringify({
              type: 'SIGN_TRANSACTION_RESPONSE',
              success: false,
              error: error instanceof Error ? error.message : String(error),
              timestamp: message.timestamp
            }));
          }
          break;

        case 'SIGN_AND_SEND_TRANSACTION':
          try {
            console.log('[BrowserScreen] Attempting to sign and send transaction...');

            // Convert array back to Uint8Array if needed
            let transaction = message.transaction;
            if (Array.isArray(transaction)) {
              transaction = new Uint8Array(transaction);
            }

            // Create connection for transaction sending
            const connection = new Connection(HELIUS_STAKED_URL || 'https://api.mainnet-beta.solana.com');

            // Use your transaction service to sign and send
            const signature = await sendTransaction(transaction, connection);

            webViewRef.current?.postMessage(JSON.stringify({
              type: 'SIGN_AND_SEND_TRANSACTION_RESPONSE',
              success: true,
              result: { signature },
              timestamp: message.timestamp
            }));
          } catch (error) {
            console.error('[BrowserScreen] Error signing and sending transaction:', error);
            webViewRef.current?.postMessage(JSON.stringify({
              type: 'SIGN_AND_SEND_TRANSACTION_RESPONSE',
              success: false,
              error: error instanceof Error ? error.message : String(error),
              timestamp: message.timestamp
            }));
          }
          break;

        case 'SIGN_ALL_TRANSACTIONS':
          try {
            console.log('[BrowserScreen] Attempting to sign all transactions...');

            // Handle multiple transactions - convert arrays back to Uint8Arrays
            const transactions = message.transactions.map((tx: any) => {
              if (Array.isArray(tx)) {
                return new Uint8Array(tx);
              }
              return tx;
            });

            // Process them one by one
            const signedTransactions = [];

            for (const tx of transactions) {
              const signedTx = await signTransaction(tx);
              // Convert back to array for transfer
              if (signedTx instanceof Uint8Array) {
                signedTransactions.push(Array.from(signedTx));
              } else {
                signedTransactions.push(signedTx);
              }
            }

            webViewRef.current?.postMessage(JSON.stringify({
              type: 'SIGN_ALL_TRANSACTIONS_RESPONSE',
              success: true,
              result: signedTransactions,
              timestamp: message.timestamp
            }));
          } catch (error) {
            console.error('[BrowserScreen] Error signing all transactions:', error);
            webViewRef.current?.postMessage(JSON.stringify({
              type: 'SIGN_ALL_TRANSACTIONS_RESPONSE',
              success: false,
              error: error instanceof Error ? error.message : String(error),
              timestamp: message.timestamp
            }));
          }
          break;

        case 'SIGN_MESSAGE':
          try {
            console.log('[BrowserScreen] Attempting to sign message...');

            // Convert array back to Uint8Array
            let messageBytes;
            if (Array.isArray(message.message)) {
              messageBytes = new Uint8Array(message.message);
            } else if (typeof message.message === 'string') {
              messageBytes = new TextEncoder().encode(message.message);
            } else {
              messageBytes = message.message;
            }

            const signedMessage = await signMessage(messageBytes);

            // Convert result back to array for transfer if needed
            let result = signedMessage;
            if (signedMessage instanceof Uint8Array) {
              result = Array.from(signedMessage);
            }

            webViewRef.current?.postMessage(JSON.stringify({
              type: 'SIGN_MESSAGE_RESPONSE',
              success: true,
              result: result,
              timestamp: message.timestamp
            }));
          } catch (error) {
            console.error('[BrowserScreen] Error signing message:', error);
            webViewRef.current?.postMessage(JSON.stringify({
              type: 'SIGN_MESSAGE_RESPONSE',
              success: false,
              error: error instanceof Error ? error.message : String(error),
              timestamp: message.timestamp
            }));
          }
          break;

        case 'CONSOLE_LOG':
          console.log('[WebView Console]', message.message);
          break;

        case 'CONSOLE_ERROR':
          console.error('[WebView Console]', message.message);
          break;

        case 'TEST_MESSAGE':
          console.log('🎉 [BrowserScreen] WebView communication working!', message.message);
          console.log('🎉 [BrowserScreen] WebView URL:', message.url);
          break;

        case 'BASIC_TEST':
          console.log('🧪 [BrowserScreen] BASIC TEST SUCCESS!', message.message);
          break;

        case 'WALLET_INJECTED':
          console.log('💰 [BrowserScreen] WALLET INJECTION SUCCESS!');
          console.log('💰 [BrowserScreen] Wallet address:', message.address);
          break;

        case 'WALLET_STANDARD_REGISTERED':
          console.log('📋 [BrowserScreen] WALLET STANDARD REGISTRATION SUCCESS!');
          console.log('📋 [BrowserScreen] Pluto wallet should now appear in dApp wallet lists');
          break;

        default:
          console.log('[BrowserScreen] Unknown message type:', message.type);
      }
    } catch (error) {
      console.error('[BrowserScreen] Error handling WebView message:', error);
    }
  };

  // Format URL for display (remove protocol)
  const formatUrlForDisplay = (url: string) => {
    return url.replace(/^https?:\/\//, '').replace(/^www\./, '');
  };

  // Validate and format URL for navigation
  const formatUrlForNavigation = (url: string) => {
    if (!url) return 'https://www.google.com';
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }
    if (url.includes('.') && !url.includes(' ')) {
      return `https://${url}`;
    }
    return `https://www.google.com/search?q=${encodeURIComponent(url)}`;
  };

  // Handle URL submission
  const handleUrlSubmit = () => {
    const formattedUrl = formatUrlForNavigation(inputUrl);
    setCurrentUrl(formattedUrl);
    setIsUrlBarFocused(false);
    webViewRef.current?.injectJavaScript(`window.location.href = "${formattedUrl}";`);
  };

  // Navigation handlers
  const goBack = () => {
    if (canGoBack) {
      webViewRef.current?.goBack();
    }
  };

  const goForward = () => {
    if (canGoForward) {
      webViewRef.current?.goForward();
    }
  };

  const refresh = () => {
    webViewRef.current?.reload();
  };

  // Intercept external app redirects to avoid bounce loops when returning
  const handleShouldStart = (request: any) => {
    try {
      const url: string = request?.url || '';
      const lower = url.toLowerCase();
      const isHttp = lower.startsWith('http://') || lower.startsWith('https://');
      const isIntent = lower.startsWith('intent://');
      const isExternalScheme = !isHttp || isIntent;

      if (isExternalScheme) {
        const now = Date.now();
        if (now - lastExternalOpenRef.current > 4000) {
          lastExternalOpenRef.current = now;
          Linking.openURL(url).catch(() => undefined);
        }
        return false; // prevent WebView from loading external scheme
      }
    } catch (e) {
      // fall through
    }
    return true;
  };

  const share = async () => {
    try {
      const result = await Share.share({
        message: currentUrl,
        url: currentUrl,
        title: 'Check out this website',
      });

      if (result.action === Share.sharedAction) {
        if (result.activityType) {
          // Shared with activity type of result.activityType
          console.log('Shared via:', result.activityType);
        } else {
          // Shared
          console.log('Content shared successfully');
        }
      } else if (result.action === Share.dismissedAction) {
        // Dismissed
        console.log('Share dismissed');
      }
    } catch (error) {
      console.error('Error sharing:', error);
    }
  };

  // Enhanced JavaScript injection that includes wallet provider
  const injectedJavaScript = `
    // FIRST - Test if JavaScript is running at all
    console.log('=== WALLET INJECTION STARTING ===');
    console.log('Current URL:', window.location.href);
    console.log('Connected wallet:', '${connected}');
    console.log('Wallet address:', '${address}');
    
    // Test message passing immediately
    try {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'TEST_MESSAGE',
          message: 'WebView JavaScript is running!',
          url: window.location.href,
          timestamp: Date.now()
        }));
      } else {
        console.log('❌ ReactNativeWebView not available');
      }
    } catch (e) {
      console.log('❌ Error testing message passing:', e);
    }
    
    ${createWalletInjectionScript()}
    
    console.log('=== WALLET INJECTION SCRIPT LOADED ===');
    
    // TEST - First check if basic logging works
    console.log('🚀 TESTING BASIC CONSOLE LOG FROM WEBVIEW');
    
    // Override console.log to ensure we can see logs in React Native
    const originalLog = console.log;
    const originalError = console.error;
    
    console.log = function(...args) {
      originalLog.apply(console, ['[WebView]', ...args]);
      try {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'CONSOLE_LOG',
            message: args.join(' '),
            timestamp: Date.now()
          }));
        }
      } catch (e) {
        originalError('Error posting console log:', e);
      }
    };
    
    // Override console.error to catch any wallet-related errors
    const originalError = console.error;
    console.error = function(...args) {
      originalError.apply(console, ['[WebView ERROR]', ...args]);
      try {
        window.ReactNativeWebView?.postMessage(JSON.stringify({
          type: 'CONSOLE_ERROR',
          message: args.join(' '),
          timestamp: Date.now()
        }));
      } catch (e) {
        // Ignore errors in logging
      }
    };
    
    // Log basic wallet operations
    console.log('[PlutoWallet] Wallet provider created for address:', publicKey);
    
    // Simple wallet detection monitoring
    setTimeout(() => {
      if (window.solana) {
        console.log('[PlutoWallet] ✅ Wallet successfully injected and detected');
        console.log('[PlutoWallet] - Connected:', window.solana.isConnected);
        console.log('[PlutoWallet] - Address:', window.solana.publicKey?.toBase58?.());
        
        // Try auto-connecting for better UX
        if (window.solana.connect && typeof window.solana.connect === 'function') {
          window.solana.connect().catch(e => console.log('[PlutoWallet] Auto-connect failed:', e));
        }
      } else {
        console.log('[PlutoWallet] ❌ Wallet injection may have failed');
      }
    }, 2000);

    // Debug current page
    console.log('[PlutoWallet] Current page:', window.location.hostname);
    if (window.location.hostname.includes('jup.ag')) {
      console.log('[PlutoWallet] 🚀 Jupiter detected - wallet should be available for trading');
    } else if (window.location.hostname.includes('pump.fun')) {
      console.log('[PlutoWallet] 🔥 PumpFun detected - wallet should be available for trading');
    } else if (window.location.hostname.includes('dexscreener.com')) {
      console.log('[PlutoWallet] 📊 DexScreener detected - wallet should be available');
    }
    
    // Original injection code
    const meta = document.createElement('meta');
    meta.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no');
    meta.setAttribute('name', 'viewport');
    document.getElementsByTagName('head')[0].appendChild(meta);
    
    // Dark mode integration
    document.documentElement.style.setProperty('--primary-bg', '${COLORS.background}');
    document.documentElement.style.setProperty('--accent-color', '${COLORS.brandPrimary}');
    
    // Add message response handler
    window.addEventListener('message', function(event) {
      const data = event.data;
      if (data && data.type && data.type.endsWith && data.type.endsWith('_RESPONSE')) {
        console.log('[PlutoWallet] Received response:', data.type);
        
        // Handle transaction signing responses
        if (data.type === 'SIGN_TRANSACTION_RESPONSE' && window._pendingTransactionSign) {
          if (data.success) {
            // Convert array back to Uint8Array if needed
            let result = data.result;
            if (Array.isArray(result)) {
              result = new Uint8Array(result);
            }
            window._pendingTransactionSign.resolve(result);
          } else {
            window._pendingTransactionSign.reject(new Error(data.error));
          }
          delete window._pendingTransactionSign;
        }
        
        // Handle transaction sending responses
        if (data.type === 'SIGN_AND_SEND_TRANSACTION_RESPONSE' && window._pendingTransactionSend) {
          if (data.success) {
            window._pendingTransactionSend.resolve(data.result);
          } else {
            window._pendingTransactionSend.reject(new Error(data.error));
          }
          delete window._pendingTransactionSend;
        }
        
        // Handle message signing responses
        if (data.type === 'SIGN_MESSAGE_RESPONSE' && window._pendingMessageSign) {
          if (data.success) {
            // Convert array back to Uint8Array if needed
            let result = data.result;
            if (Array.isArray(result)) {
              result = new Uint8Array(result);
            }
            window._pendingMessageSign.resolve(result);
          } else {
            window._pendingMessageSign.reject(new Error(data.error));
          }
          delete window._pendingMessageSign;
        }

        // Handle all transactions signing responses
        if (data.type === 'SIGN_ALL_TRANSACTIONS_RESPONSE' && window._pendingTransactionsSign) {
          if (data.success) {
            // Convert arrays back to Uint8Arrays if needed
            let result = data.result;
            if (Array.isArray(result)) {
              result = result.map(tx => {
                if (Array.isArray(tx)) {
                  return new Uint8Array(tx);
                }
                return tx;
              });
            }
            window._pendingTransactionsSign.resolve(result);
          } else {
            window._pendingTransactionsSign.reject(new Error(data.error));
          }
          delete window._pendingTransactionsSign;
        }
      }
    });
    
    console.log('[PlutoWallet] Injection script setup complete');
    
    true;
  `;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Browser Header - Single Row Design */}
      <LinearGradient
        colors={[COLORS.background, COLORS.lightBackground]}
        style={styles.header}
      >
        {/* Clean Browser Row */}
        <View style={styles.browserRow}>
          {/* Close Button */}
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeButton}>
            <Ionicons name="close" size={16} color={COLORS.white} />
          </TouchableOpacity>

          {/* Integrated URL Bar with Navigation */}
          <View style={styles.integratedUrlBar}>
            <View style={[styles.urlBarWithControls, isUrlBarFocused && styles.urlBarFocused]}>
              {/* Left Navigation Controls */}
              <View style={styles.inlineControls}>
                <TouchableOpacity
                  onPress={goBack}
                  style={[styles.inlineNavButton, !canGoBack && styles.disabledButton]}
                  disabled={!canGoBack}
                >
                  <Ionicons
                    name="chevron-back"
                    size={16}
                    color={canGoBack ? COLORS.white : COLORS.greyMid}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={goForward}
                  style={[styles.inlineNavButton, !canGoForward && styles.disabledButton]}
                  disabled={!canGoForward}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={canGoForward ? COLORS.white : COLORS.greyMid}
                  />
                </TouchableOpacity>

                <TouchableOpacity onPress={refresh} style={styles.inlineNavButton}>
                  <Ionicons name="refresh" size={16} color={COLORS.white} />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    const homeUrl = 'https://jup.ag';
                    setCurrentUrl(homeUrl);
                    setInputUrl(homeUrl);
                    webViewRef.current?.injectJavaScript(`window.location.href = "${homeUrl}";`);
                  }}
                  style={styles.inlineNavButton}
                >
                  <Ionicons name="home" size={16} color={COLORS.white} />
                </TouchableOpacity>
              </View>

              {/* URL Input */}
              <TextInput
                style={styles.integratedUrlInput}
                value={isUrlBarFocused ? inputUrl : formatUrlForDisplay(currentUrl)}
                onChangeText={setInputUrl}
                onFocus={() => {
                  setIsUrlBarFocused(true);
                  setInputUrl(currentUrl);
                }}
                onBlur={() => setIsUrlBarFocused(false)}
                onSubmitEditing={handleUrlSubmit}
                placeholder="Search or enter website"
                placeholderTextColor={COLORS.greyMid}
                returnKeyType="go"
                autoCapitalize="none"
                autoCorrect={false}
                selectTextOnFocus={true}
              />

              {/* Right Action Controls */}
              <View style={styles.inlineRightControls}>
                <TouchableOpacity onPress={share} style={styles.inlineNavButton}>
                  <Ionicons name="share-outline" size={16} color={COLORS.white} />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>

        {/* Progress Bar */}
        {isLoading && progress > 0 && progress < 1 && (
          <View style={styles.progressBarContainer}>
            <View style={[styles.progressBar, { width: `${progress * 100}%` }]} />
          </View>
        )}
      </LinearGradient>

      {/* WebView */}
      <View style={styles.webViewContainer}>
        <WebView
          ref={webViewRef}
          source={{ uri: currentUrl }}
          style={styles.webView}
          injectedJavaScript={injectedJavaScript}
          onMessage={handleWebViewMessage}
          startInLoadingState={true}
          onShouldStartLoadWithRequest={handleShouldStart}

          onLoadProgress={({ nativeEvent }) => {
            setProgress(nativeEvent.progress);
          }}

          onNavigationStateChange={(navState) => {
            setCanGoBack(navState.canGoBack);
            setCanGoForward(navState.canGoForward);
            setCurrentUrl(navState.url);
            if (!isUrlBarFocused) {
              setInputUrl(navState.url);
            }
          }}
          renderLoading={() => (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={COLORS.brandPrimary} />
              <Text style={styles.loadingText}>Loading...</Text>
            </View>
          )}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            console.warn('[BrowserScreen] WebView error: ', nativeEvent);
            setIsLoading(false);
          }}
          textZoom={100}
          allowsInlineMediaPlayback={true}
          mediaPlaybackRequiresUserAction={false}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          cacheEnabled={true}
          mixedContentMode="compatibility"
          thirdPartyCookiesEnabled={true}
          sharedCookiesEnabled={true}
          injectedJavaScriptBeforeContentLoaded={connected && address ? `
            console.log('🚀 JavaScript BEFORE content loaded - early wallet injection');
            window.plutoWalletInjectionAttempted = true;
            
            // EARLY WALLET INJECTION for immediate dApp detection
            if (!window.plutoEarlyInjected) {
              window.plutoEarlyInjected = true;
              console.log('[PlutoWallet] Early injection starting for: ${address}');
              
              // Basic early injection for immediate detection
              if (!window.solana) {
                window.solana = {
                  isPluto: true,
                  isPhantom: false,
                  isConnected: true,
                  connected: true,
                  publicKey: { toBase58: () => '${address}' },
                  connect: () => Promise.resolve({ publicKey: { toBase58: () => '${address}' } }),
                  disconnect: () => Promise.resolve(),
                  signTransaction: () => Promise.reject(new Error('Full injection not ready')),
                  signMessage: () => Promise.reject(new Error('Full injection not ready'))
                };
                console.log('[PlutoWallet] Early window.solana injected');
              }
              
              if (!window.phantom) {
                window.phantom = { solana: window.solana };
                console.log('[PlutoWallet] Early window.phantom injected');
              }
              
              if (!window.pluto) {
                window.pluto = window.solana;
                console.log('[PlutoWallet] Early window.pluto injected');
              }
            }
            
            true;
          ` : `
            console.log('🚀 JavaScript BEFORE content loaded - wallet not ready yet');
            true;
          `}
          onLoadStart={() => {
            setIsLoading(true);
            setProgress(0);
            console.log('[BrowserScreen] 🔄 Page load starting - will inject wallet...');
          }}
          onLoadEnd={() => {
            setIsLoading(false);
            setProgress(1);
            console.log('[BrowserScreen] 🌐 Page loaded successfully');
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
  },
  browserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  closeButton: {
    width: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 14,
    backgroundColor: COLORS.lighterBackground,
  },

  integratedUrlBar: {
    flex: 1,
  },
  urlBarWithControls: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 22,
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    minHeight: 40,
  },
  urlBarFocused: {
    borderColor: COLORS.brandPrimary,
    backgroundColor: COLORS.lightBackground,
  },
  inlineControls: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 4,
  },
  inlineRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 4,
  },
  inlineNavButton: {
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    marginHorizontal: 1,
  },
  disabledButton: {
    opacity: 0.4,
  },
  integratedUrlInput: {
    flex: 1,
    marginHorizontal: 8,
    fontSize: 14,
    color: COLORS.white,
    fontFamily: TYPOGRAPHY.fontFamily,
    textAlign: 'left',
    minHeight: 32,
  },
  progressBarContainer: {
    height: 2,
    backgroundColor: COLORS.borderDarkColor,
    borderRadius: 1,
    overflow: 'hidden',
    marginTop: 6,
  },
  progressBar: {
    height: '100%',
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 1,
  },
  webViewContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  webView: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: COLORS.white,
    fontFamily: TYPOGRAPHY.fontFamily,
  },
});

export default BrowserScreen; 