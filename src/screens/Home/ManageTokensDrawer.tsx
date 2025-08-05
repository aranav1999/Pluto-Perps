import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  Switch,
  Image,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { BaseDrawer } from '@/shared/components/drawers';
import COLORS from '@/assets/colors';
import { styles } from './ManageTokensDrawer.styles';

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
  const { t } = useTranslation();
  const scrollViewRef = useRef<ScrollView>(null);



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
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      title={t('manageTokens.title')}
      allowDragToClose={true}
      allowBackdropClose={true}
    >
      <View style={styles.subtitleContainer}>
        <Text style={styles.subtitle}>
          {t('manageTokens.subtitle')}
        </Text>
      </View>

      <ScrollView
        ref={scrollViewRef}
        style={styles.tokenList}
        showsVerticalScrollIndicator={false}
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
                      onError={() => console.log(t('manageTokens.loadImageError'), token.logoURI)}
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
    </BaseDrawer>
  );
}; 