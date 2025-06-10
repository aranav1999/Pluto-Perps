import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  Switch,
  Image,
  SafeAreaView,
  Animated,
  Dimensions,
  PanResponder,
} from 'react-native';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { styles } from './ManageTokensDrawer.styles';

const { height: screenHeight } = Dimensions.get('window');

interface Token {
  address: string;
  symbol: string;
  name?: string;
  logoURI?: string;
  balance: string | number;
  balanceInUSD?: number;
  priceInUSD?: number;
}

interface ManageTokensDrawerProps {
  visible: boolean;
  onClose: () => void;
  tokens: Token[];
  hiddenTokens: Set<string>;
  onToggleToken: (tokenAddress: string) => void;
}

export const ManageTokensDrawer: React.FC<ManageTokensDrawerProps> = ({
  visible,
  onClose,
  tokens,
  hiddenTokens,
  onToggleToken,
}) => {
  const [slideAnim] = useState(new Animated.Value(screenHeight));
  const [backdropOpacity] = useState(new Animated.Value(0));
  const scrollViewRef = useRef<ScrollView>(null);
  const [isScrolledToTop, setIsScrolledToTop] = useState(true);

  // Improved animation for smoother drawer motion
  useEffect(() => {
    if (visible) {
      // Reset animation values to ensure consistent starting position
      slideAnim.setValue(screenHeight);
      backdropOpacity.setValue(0);
      
      // Small delay to ensure reset is complete
      setTimeout(() => {
        // Fade in backdrop with easing
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }).start();
        
        // Slide up drawer with smooth, slower spring configuration
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          tension: 40,
          friction: 7,
        }).start();
      }, 50);
    } else {
      // Start both animations simultaneously for smooth closing
      Animated.parallel([
        // Fade out backdrop slowly
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 500,
          useNativeDriver: true,
        }),
        // Slide down drawer with very smooth spring
        Animated.spring(slideAnim, {
          toValue: screenHeight,
          useNativeDriver: true,
          tension: 35,
          friction: 8,
        })
      ]).start(() => {
        // Reset to initial position after animation completes
        slideAnim.setValue(screenHeight);
        backdropOpacity.setValue(0);
      });
    }
  }, [visible, slideAnim, backdropOpacity]);

  // Drag-to-close implementation that works with ScrollView
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: (evt) => {
      // Only capture gestures in the header area initially
      const { pageY } = evt.nativeEvent;
      const drawerTopY = screenHeight * 0.12;
      const headerHeight = 120;
      return pageY < drawerTopY + headerHeight;
    },
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      const { pageY } = evt.nativeEvent;
      const drawerTopY = screenHeight * 0.12;
      const headerHeight = 120;
      const isInHeaderArea = pageY < drawerTopY + headerHeight;
      
      // Always capture in header area when dragging down
      if (isInHeaderArea && gestureState.dy > 5) {
        return true;
      }
      
      // In scroll area, only capture if at top and dragging down
      if (!isInHeaderArea && isScrolledToTop && gestureState.dy > 5) {
        return Math.abs(gestureState.dy) > Math.abs(gestureState.dx);
      }
      
      return false;
    },
    onPanResponderGrant: () => {
      // Successfully captured the gesture
    },
    onPanResponderMove: (_, gestureState) => {
      if (gestureState.dy > 0) {
        // Apply drag with resistance
        const dragValue = gestureState.dy * 0.85;
        slideAnim.setValue(dragValue);
      }
    },
    onPanResponderRelease: (_, gestureState) => {
      const shouldClose = gestureState.dy > 70 || gestureState.vy > 0.25;
      
      if (shouldClose) {
        onClose();
      } else {
        // Spring back to original position
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          tension: 35,
          friction: 7,
        }).start();
      }
    },
    onPanResponderTerminationRequest: () => false,
  });

  const handleScroll = (event: any) => {
    const yOffset = event.nativeEvent.contentOffset.y;
    setIsScrolledToTop(yOffset <= 5);
  };

  const formatTokenAmount = (amount: string | number): string => {
    const num = typeof amount === 'string' ? parseFloat(amount) : amount;
    if (isNaN(num)) return '0';
    
    if (num >= 1000000) {
      return (num / 1000000).toFixed(2) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(2) + 'K';
    } else if (num >= 1) {
      return num.toFixed(2);
    } else if (num > 0) {
      return num.toFixed(4);
    } else {
      return '0';
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <TouchableOpacity style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        
        <Animated.View
          style={[
            styles.drawer,
            {
              transform: [{ translateY: slideAnim }],
            },
          ]}
          {...panResponder.panHandlers}
        >
          <SafeAreaView style={styles.container}>
            {/* Handle bar */}
            <View style={styles.handleBar} />
            
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.title}>Manage Tokens</Text>
              <Text style={styles.subtitle}>
                Choose which tokens to display
              </Text>
            </View>

            {/* Token list */}
            <ScrollView 
              ref={scrollViewRef}
              style={styles.tokenList} 
              showsVerticalScrollIndicator={false}
              onScroll={handleScroll}
              scrollEventThrottle={16}
              bounces={false}
            >
              {tokens.filter(token => token && typeof token === 'object').map((token, index) => {
                // Ensure we have safe values for all text fields
                const safeSymbol = token.symbol || 'TOKEN';
                const safeName = token.name || safeSymbol || 'Unknown Token';
                const safeAddress = token.address || `token-${index}`;
                const safeBalance = token.balance || 0;
                
                return (
                  <View key={safeAddress} style={styles.tokenItem}>
                    <View style={styles.tokenLeft}>
                      <View style={styles.tokenIconContainer}>
                        {token.logoURI ? (
                          <Image 
                            source={{ uri: token.logoURI }} 
                            style={styles.tokenIcon}
                            onError={() => console.log('Failed to load token image:', token.logoURI)}
                          />
                        ) : (
                          <View style={styles.tokenIconPlaceholder}>
                            <Text style={styles.tokenIconText}>
                              {safeSymbol.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}
                      </View>
                      
                      <View style={styles.tokenInfo}>
                        <View style={styles.tokenNameRow}>
                          <Text style={styles.tokenName} numberOfLines={1}>
                            {safeName}
                          </Text>
                        </View>
                        <Text style={styles.tokenBalance}>
                          {formatTokenAmount(safeBalance)} {safeSymbol}
                        </Text>
                      </View>
                    </View>
                    
                    <Switch
                      value={!hiddenTokens.has(safeAddress)}
                      onValueChange={() => onToggleToken(safeAddress)}
                      trackColor={{ false: '#767577', true: COLORS.brandPrimary }}
                      thumbColor="#f4f3f4"
                    />
                  </View>
                );
              })}
            </ScrollView>
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  );
}; 