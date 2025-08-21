import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { selectIsDriftServiceReady } from '@/shared/state/driftService/selectors';
import COLORS from '@/assets/colors';

/**
 * TradingViewPreloader - Preloads the TradingView WebView as soon as drift service is ready
 * 
 * This component:
 * 1. Monitors drift service readiness state
 * 2. Starts loading the WebView immediately when drift is ready
 * 3. Signals to other components that the chart is pre-warmed
 * 4. Reduces perceived loading time when user navigates to Perps screen
 * 
 * Benefits:
 * - WebView initialization happens in background while user is on other screens
 * - DNS resolution, initial page load, and JavaScript initialization happen early
 * - Chart appears faster when user navigates to Perps screen
 */

class TradingViewPreloaderManager {
  private static instance: TradingViewPreloaderManager;
  private isPrewarmed = false;
  private callbacks: ((isPrewarmed: boolean) => void)[] = [];

  static getInstance(): TradingViewPreloaderManager {
    if (!TradingViewPreloaderManager.instance) {
      TradingViewPreloaderManager.instance = new TradingViewPreloaderManager();
    }
    return TradingViewPreloaderManager.instance;
  }

  setPrewarmed(prewarmed: boolean) {
    this.isPrewarmed = prewarmed;
    
    // Notify all subscribers
    this.callbacks.forEach(callback => {
      try {
        callback(prewarmed);
      } catch (error) {
        console.warn('TradingViewPreloader callback error:', error);
      }
    });
  }

  getPrewarmedState() {
    return this.isPrewarmed;
  }

  subscribe(callback: (isPrewarmed: boolean) => void) {
    this.callbacks.push(callback);
    // Immediately call with current state
    callback(this.isPrewarmed);
    
    // Return unsubscribe function
    return () => {
      const index = this.callbacks.indexOf(callback);
      if (index > -1) {
        this.callbacks.splice(index, 1);
      }
    };
  }

  reset() {
    this.isPrewarmed = false;
    this.callbacks.forEach(callback => callback(false));
  }
}

export const tradingViewPreloaderManager = TradingViewPreloaderManager.getInstance();

const TradingViewPreloader: React.FC = () => {
  const isDriftServiceReady = useAppSelector(selectIsDriftServiceReady);
  const webViewRef = useRef<WebView>(null);
  const [shouldPreload, setShouldPreload] = useState(false);

  // Start preloading when drift service becomes ready
  useEffect(() => {
    if (isDriftServiceReady && !shouldPreload) {
      console.log('🚀 TradingViewPreloader: Drift service ready, starting WebView preload');
      setShouldPreload(true);
    }
  }, [isDriftServiceReady, shouldPreload]);

  // Handle WebView load completion
  const handleWebViewLoadEnd = () => {
    console.log('✅ TradingViewPreloader: WebView preloaded successfully - chart is now pre-warmed');
    tradingViewPreloaderManager.setPrewarmed(true);
  };

  // Handle WebView load error
  const handleWebViewError = () => {
    console.warn('❌ TradingViewPreloader: WebView preload failed');
    tradingViewPreloaderManager.setPrewarmed(false);
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      tradingViewPreloaderManager.reset();
    };
  }, []);

  if (!shouldPreload) {
    return null;
  }

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        source={{ uri: 'https://tv-chart-perps.vercel.app/' }}
        style={styles.webView}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        startInLoadingState={false}
        mixedContentMode="compatibility"
        allowsInlineMediaPlayback={true}
        mediaPlaybackRequiresUserAction={false}
        nestedScrollEnabled={false}
        bounces={false}
        scrollEnabled={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        cacheEnabled={true} // Enable caching for preloaded content
        onLoadEnd={handleWebViewLoadEnd}
        onError={handleWebViewError}
        allowsBackForwardNavigationGestures={false}
        allowsLinkPreview={false}
        pagingEnabled={false}
        androidLayerType="hardware"
        setSupportMultipleWindows={false}
        injectedJavaScriptBeforeContentLoaded={`
          window.isReactNativeWebView = true;
          window.isPreloadedWebView = true;
          
          // Set background color immediately to prevent white flash
          document.documentElement.style.backgroundColor = 'rgba(0, 19, 29, 1)';
          document.body.style.backgroundColor = 'rgba(0, 19, 29, 1)';
          
          // Enable touch events for chart navigation
          document.addEventListener('DOMContentLoaded', function() {
            document.body.style.touchAction = 'auto';
            document.documentElement.style.touchAction = 'auto';
          });

          // Block external popups (e.g., TradingView logo)
          (function(){
            try {
              const blockedHosts = ['tradingview.com', 'www.tradingview.com'];
              const _open = window.open;
              window.open = function(url){
                try {
                  if (url && blockedHosts.some(h => String(url).indexOf(h) !== -1)) {
                    return null;
                  }
                } catch(e) {}
                return _open ? _open.apply(window, arguments) : null;
              };

              // Intercept clicks on anchors pointing to blocked hosts
              document.addEventListener('click', function(e){
                try {
                  var el = e.target;
                  while (el && el.tagName && el !== document.body) {
                    if (el.tagName.toLowerCase() === 'a') {
                      var href = el.getAttribute('href') || '';
                      if (blockedHosts.some(h => href.indexOf(h) !== -1)) {
                        e.preventDefault();
                        e.stopPropagation();
                        return false;
                      }
                    }
                    el = el.parentNode;
                  }
                } catch(err) {}
              }, true);
            } catch(err) {}
          })();
        `}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: -1000, // Hide off-screen but keep it rendering
    left: 0,
    width: 1,
    height: 1,
    opacity: 0,
    zIndex: -1,
  },
  webView: {
    flex: 1,
    backgroundColor: COLORS.backgroundHomeScreen,
  },
});

export default TradingViewPreloader;