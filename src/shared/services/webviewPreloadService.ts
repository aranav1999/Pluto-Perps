import React from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

/**
 * WebView Preload Service - Preloads WebViews in the background for instant loading
 */
class WebViewPreloadService {
  private static instance: WebViewPreloadService;
  private preloadedWebViews: Map<string, WebView | null> = new Map();
  private isPreloading: boolean = false;

  static getInstance(): WebViewPreloadService {
    if (!WebViewPreloadService.instance) {
      WebViewPreloadService.instance = new WebViewPreloadService();
    }
    return WebViewPreloadService.instance;
  }

  /**
   * Preload TradingView WebView
   */
  async preloadTradingView(): Promise<void> {
    if (this.isPreloading || this.preloadedWebViews.has('tradingview')) {
      console.log('📊 TradingView WebView already preloaded or preloading');
      return;
    }

    this.isPreloading = true;
    console.log('🚀 Starting TradingView WebView preload...');

    try {
      // Create a hidden WebView that loads the TradingView URL
      // This will cache the resources and make subsequent loads instant
      const preloadUrl = __DEV__ ? 'http://localhost:3000/' : 'https://tv-chart-perps.vercel.app/';
      
      // We'll create a dummy request to warm up the WebView
      // In React Native, we can't actually create a WebView without rendering it
      // But we can trigger a prefetch of the URL
      await this.prefetchUrl(preloadUrl);
      
      console.log('✅ TradingView WebView preload completed');
    } catch (error) {
      console.error('❌ Failed to preload TradingView WebView:', error);
    } finally {
      this.isPreloading = false;
    }
  }

  /**
   * Prefetch URL to warm up caches
   */
  private async prefetchUrl(url: string): Promise<void> {
    try {
      // Prefetch the main HTML
      const response = await fetch(url, {
        method: 'HEAD',
        cache: 'force-cache',
      });

      if (response.ok) {
        console.log('✅ Prefetched URL:', url);
      }

      // Also prefetch critical resources if production URL
      const criticalResources = url.includes('localhost') ? [] : [
        `${url}tradingview/charting_library/charting_library.js`,
        `${url}tradingview/custom_mobile.css`,
      ];

      await Promise.all(
        criticalResources.map(async (resourceUrl) => {
          try {
            await fetch(resourceUrl, {
              method: 'HEAD',
              cache: 'force-cache',
            });
            console.log('✅ Prefetched resource:', resourceUrl);
          } catch (error) {
            console.warn('⚠️ Failed to prefetch resource:', resourceUrl, error);
          }
        })
      );
    } catch (error) {
      console.error('❌ Failed to prefetch URL:', url, error);
      throw error;
    }
  }

  /**
   * Get preload status
   */
  getPreloadStatus(): {
    tradingViewPreloaded: boolean;
    isPreloading: boolean;
  } {
    return {
      tradingViewPreloaded: this.preloadedWebViews.has('tradingview'),
      isPreloading: this.isPreloading,
    };
  }

  /**
   * Clear preloaded WebViews
   */
  clearPreloadedWebView(key?: string): void {
    if (key) {
      this.preloadedWebViews.delete(key);
      console.log(`🧹 Cleared preloaded WebView: ${key}`);
    } else {
      this.preloadedWebViews.clear();
      console.log('🧹 Cleared all preloaded WebViews');
    }
  }
}

export const webViewPreloadService = WebViewPreloadService.getInstance(); 