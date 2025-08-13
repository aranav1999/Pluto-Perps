import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Animated,
} from 'react-native';
import { PanGestureHandler } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';
import { TokenOptionsDrawerProps } from '../types';

const TokenOptionsDrawer: React.FC<TokenOptionsDrawerProps> = ({
  isVisible,
  onClose,
  translateY,
  backdropOpacity,
  dragY,
  onGestureEvent,
  onHandlerStateChange,
  onLaunchViaPumpFun,
  onViewMyTokens,
}) => {
  const { t } = useTranslation();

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
            styles.tokenOptionsBottomSheet,
            {
              transform: [
                { translateY: translateY },
                { translateY: dragY },
              ],
            },
          ]}>
          {/* Drag Handle */}
          <View style={styles.dragHandle} />

          {/* Content */}
          <View style={styles.tokenOptionsContent}>
            <Text style={styles.tokenOptionsTitle}>{t('sideDrawer.tokenOptions.title')}</Text>
            <Text style={styles.tokenOptionsSubtitle}>
              {t('sideDrawer.tokenOptions.subtitle')}
            </Text>

            {/* Launch Token Option */}
            <TouchableOpacity
              style={styles.tokenOption}
              onPress={() => {
                console.log('Launch token option pressed');
                // For consistency with new behavior, go to My Tokens (LaunchedTokens)
                onViewMyTokens?.();
              }}
              activeOpacity={0.6}>
              <View style={styles.tokenOptionLeft}>
                <View style={styles.tokenOptionIcon}>
                  <Icons.RocketIcon width={22} height={22} color={COLORS.brandBlue} />
                </View>
                <View style={styles.tokenOptionInfo}>
                  <Text style={styles.tokenOptionTitle}>{t('sideDrawer.tokenOptions.launchViaPumpFun.title')}</Text>
                  <Text style={styles.tokenOptionDescription}>
                    {t('sideDrawer.tokenOptions.launchViaPumpFun.description')}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            {/* My Launched Tokens Option */}
            <TouchableOpacity
              style={styles.tokenOption}
              onPress={() => {
                console.log('My Tokens option pressed');
                onViewMyTokens?.();
              }}
              activeOpacity={0.6}>
              <View style={styles.tokenOptionLeft}>
                <View style={styles.tokenOptionIcon}>
                  <Icons.walletIcon width={22} height={22} color={COLORS.brandBlue} />
                </View>
                <View style={styles.tokenOptionInfo}>
                  <Text style={styles.tokenOptionTitle}>{t('sideDrawer.tokenOptions.myLaunchedTokens.title')}</Text>
                  <Text style={styles.tokenOptionDescription}>
                    {t('sideDrawer.tokenOptions.myLaunchedTokens.description')}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </PanGestureHandler>
    </Modal>
  );
};

export default TokenOptionsDrawer; 