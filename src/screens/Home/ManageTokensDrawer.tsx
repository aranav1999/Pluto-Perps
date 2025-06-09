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

// Inline styles to fix import issue
const styles = {
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0)',
    justifyContent: 'flex-end' as const,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  drawer: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: screenHeight * 0.88, // Increased size
    position: 'absolute' as const,
    bottom: 0,
    left: 0,
    right: 0,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: -4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 20,
  },
  container: {
    flex: 1,
  },
  handleBar: {
    width: 40,
    height: 4,
    backgroundColor: COLORS.greyMid,
    borderRadius: 2,
    alignSelf: 'center' as const,
    marginTop: 12,
    marginBottom: 24,
    opacity: 0.6,
  },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
  },
  title: {
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    textAlign: 'center' as const,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    textAlign: 'center' as const,
    opacity: 0.8,
  },
  tokenList: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 8,
  },
  tokenItem: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    alignItems: 'center' as const,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
    backgroundColor: 'transparent',
  },
  tokenLeft: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    flex: 1,
  },
  tokenIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 16,
  },
  tokenIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  tokenIconPlaceholder: {
    width: '100%' as const,
    height: '100%' as const,
    borderRadius: 22,
    backgroundColor: COLORS.brandPurpleBg,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  tokenIconText: {
    color: COLORS.brandPrimary,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  tokenInfo: {
    flex: 1,
  },
  tokenNameRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    marginBottom: 4,
  },
  tokenName: {
    fontSize: TYPOGRAPHY.size.md,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    flex: 1,
  },
  tokenSymbol: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.brandPrimary,
    fontWeight: TYPOGRAPHY.weights.medium,
    backgroundColor: COLORS.brandPurpleBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  tokenBalance: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    marginTop: 2,
  },
};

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

  // Animation for drawer
  useEffect(() => {
    if (visible) {
      // Fade in backdrop
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
      
      // Slide up drawer
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 65,
        friction: 10,
      }).start();
    } else {
      // Fade out backdrop
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start();
      
      // Slide down drawer
      Animated.spring(slideAnim, {
        toValue: screenHeight,
        useNativeDriver: true,
        tension: 80,
        friction: 8,
      }).start();
    }
  }, [visible, slideAnim, backdropOpacity]);

  // Pan responder for swipe to close - works on header area always, scroll area only when at top
  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      const { pageY } = evt.nativeEvent;
      const drawerTopY = screenHeight * 0.12; // Top of drawer
      const headerHeight = 100; // Header area height
      
      // Allow drag on header area always, or on scroll area when at top
      return (gestureState.dy > 0) && 
             ((pageY < drawerTopY + headerHeight) || isScrolledToTop);
    },
    onPanResponderMove: (_, gestureState) => {
      if (gestureState.dy > 0) {
        slideAnim.setValue(gestureState.dy);
      }
    },
    onPanResponderRelease: (_, gestureState) => {
      if (gestureState.dy > 100 || gestureState.vy > 0.3) {
        onClose();
      } else {
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          tension: 65,
          friction: 10,
        }).start();
      }
    },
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
                          <Text style={styles.tokenSymbol}>
                            {safeSymbol}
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