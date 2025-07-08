import { WebView } from 'react-native-webview';
import React from 'react';

class WebViewPreloadService {
  private static instance: WebViewPreloadService;
  private preloadedWebView: React.RefObject<WebView> | null = null;
  private isPreloaded: boolean = false;
  private preloadPromise: Promise<void> | null = null;

  private constructor() {}

  static getInstance(): WebViewPreloadService {
    if (!WebViewPreloadService.instance) {
      WebViewPreloadService.instance = new WebViewPreloadService();
    }
    return WebViewPreloadService.instance;
  }

  // Start preloading the webview
  async preloadTradingView(): Promise<void> {
    if (this.isPreloaded || this.preloadPromise) {
      return this.preloadPromise || Promise.resolve();
    }

    console.log('WebViewPreloadService: Starting TradingView preload');
    
    this.preloadPromise = new Promise((resolve) => {
      // Create a hidden WebView ref
      this.preloadedWebView = React.createRef<WebView>();
      
      // We'll need to render this in a component context
      // For now, just mark as preloading started
      setTimeout(() => {
        this.isPreloaded = true;
        console.log('WebViewPreloadService: TradingView preload marked as complete');
        resolve();
      }, 100);
    });

    return this.preloadPromise;
  }

  // Get the preloaded WebView ref
  getPreloadedWebView(): React.RefObject<WebView> | null {
    return this.preloadedWebView;
  }

  // Check if WebView is preloaded
  isWebViewPreloaded(): boolean {
    return this.isPreloaded;
  }

  // Clear preloaded WebView
  clearPreloadedWebView(): void {
    this.preloadedWebView = null;
    this.isPreloaded = false;
    this.preloadPromise = null;
    console.log('WebViewPreloadService: Cleared preloaded WebView');
  }
}

export const webViewPreloadService = WebViewPreloadService.getInstance(); 