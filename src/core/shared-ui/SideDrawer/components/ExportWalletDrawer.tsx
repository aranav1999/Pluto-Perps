import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableWithoutFeedback,
  Animated,
  ActivityIndicator,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { PanGestureHandler } from 'react-native-gesture-handler';
import COLORS from '@/assets/colors';
import { styles } from '../SideDrawer.styles';
import { ExportWalletDrawerProps } from '../types';

const ExportWalletDrawer: React.FC<ExportWalletDrawerProps> = ({
  isVisible,
  onClose,
  translateY,
  backdropOpacity,
  dragY,
  onGestureEvent,
  onHandlerStateChange,
}) => {
  const [isWebViewLoading, setIsWebViewLoading] = useState(true);
  


  return (
    <Modal
      transparent
      visible={isVisible}
      onRequestClose={onClose}
      animationType="none">
      {/* Backdrop */}
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View
          style={[
            styles.exportBackdrop,
            {
              opacity: backdropOpacity,
            },
          ]}
        />
      </TouchableWithoutFeedback>

      {/* Bottom Sheet Container */}
      <PanGestureHandler
        onGestureEvent={onGestureEvent}
        onHandlerStateChange={onHandlerStateChange}>
        <Animated.View
          style={[
            styles.exportBottomSheet,
            {
              transform: [
                { translateY: translateY },
                { translateY: dragY },
              ],
            },
          ]}>
          {/* Drag Handle */}
          <View style={styles.dragHandle} />

          {/* WebView Container */}
          <View style={styles.webViewContainer}>
            {isWebViewLoading && (
              <View style={styles.loadingContainer}>
                <ActivityIndicator
                  size="large"
                  color={COLORS.brandPrimary}
                />
                <Text style={styles.loadingText}>Loading...</Text>
              </View>
            )}

            <WebView
              source={{
                uri: 'https://privy-export.netlify.app/',
              }}
              userAgent="Mozilla/5.0 (Mobile; rv:1.0) Gecko/1.0 Firefox/1.0"
              style={styles.webView}
              onLoadStart={() => setIsWebViewLoading(true)}
              onLoadEnd={() => setIsWebViewLoading(false)}
              onError={syntheticEvent => {
                const { nativeEvent } = syntheticEvent;
                console.warn('WebView error: ', nativeEvent);
                setIsWebViewLoading(false);
              }}
              startInLoadingState={true}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              allowsInlineMediaPlayback={true}
              mediaPlaybackRequiresUserAction={false}
              scalesPageToFit={false}
              userScalable={false}
              initialScale={1.0}
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              injectedJavaScript={`
                // Set dark color scheme for keyboard
                const style = document.createElement('style');
                style.innerHTML = '* { color-scheme: dark; } html { color-scheme: dark; } input, textarea, select { color-scheme: dark; }';
                document.head.appendChild(style);
                
                // Also add meta tag for color scheme
                const meta = document.createElement('meta');
                meta.name = 'color-scheme';
                meta.content = 'dark';
                document.head.appendChild(meta);
                
                true; // Required for injectedJavaScript
              `}
            />
          </View>
        </Animated.View>
      </PanGestureHandler>
    </Modal>
  );
};

export default ExportWalletDrawer; 