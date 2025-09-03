import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Animated,
  Alert,
  Image,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { PanGestureHandler } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';
import TransferBalanceButton from '@/core/profile/components/transfer-balance-button/transferBalanceButton';
import { SwipeToConfirmSlider } from '@/modules/swap/components/SwipeToConfirmSlider';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { selectPortfolioTokens } from '@/shared/state/portfolio/selectors';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface DeleteWalletWarningDrawerProps {
  isVisible: boolean;
  onClose: () => void;
  translateY: any;
  backdropOpacity: any;
  dragY: any;
  onGestureEvent: any;
  onHandlerStateChange: any;
  onConfirmDelete: () => void;
}

const DeleteWalletWarningDrawer: React.FC<DeleteWalletWarningDrawerProps> = ({
  isVisible,
  onClose,
  translateY,
  backdropOpacity,
  dragY,
  onGestureEvent,
  onHandlerStateChange,
  onConfirmDelete,
}) => {
  const [showTransferModal, setShowTransferModal] = useState(false);
  
  // Get portfolio data from Redux
  const portfolioTokens = useAppSelector(selectPortfolioTokens);
  
  // Calculate total available balance in USD (sum of all token values)
  const totalBalanceUSD = portfolioTokens && portfolioTokens.length > 0 
    ? portfolioTokens
        .reduce((total, token) => {
          const tokenValue = parseFloat(token.balance || '0') * (token.priceInUSD || 0);
          return total + tokenValue;
        }, 0)
        .toFixed(2)
    : '0.00';

  const handleConfirmDelete = () => {
    onConfirmDelete();
  };

  const handleTransferFunds = () => {
    setShowTransferModal(true);
  };

  return (
    <>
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
                height: SCREEN_HEIGHT * 0.6, // 60% of screen height
                transform: [
                  { translateY: translateY },
                  { translateY: dragY },
                ],
              },
            ]}>
            {/* Drag Handle */}
            <View style={styles.dragHandle} />

            {/* Header */}
            <View style={newStyles.header}>
              <Text style={newStyles.headerTitle}>Delete Wallet</Text>
            </View>

            {/* Content */}
            <View style={newStyles.container}>
              {/* Pluto Image */}
              <View style={newStyles.plutoImageContainer}>
                <Image 
                  source={require('@/assets/images/mean_pluto_blue.png')}
                  style={newStyles.plutoImage}
                  resizeMode="contain"
                />
              </View>

              {/* Combined Transfer and Balance Section */}
              <View style={newStyles.combinedSection}>
                {/* Transfer your funds part */}
                <TouchableOpacity 
                  style={newStyles.transferPart}
                  onPress={handleTransferFunds}
                  activeOpacity={0.7}
                >
                  <View style={newStyles.transferContent}>
                    <Text style={newStyles.transferTitle}>Transfer your funds</Text>
                    <View style={newStyles.warningInline}>
                      <View style={newStyles.warningIconContainer}>
                        <Icons.WarningTriangle width={28} height={28} color="#FFD700" />
                      </View>
                      <Text style={newStyles.warningInlineText}>
                        Once you delete your wallet, all funds will be permanently lost if not transferred first.
                      </Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: 20, color: COLORS.white}}>›</Text>
                </TouchableOpacity>

                {/* Separator Line */}
                <View style={newStyles.separatorLine} />

                {/* Available Balance part */}
                <View style={newStyles.balancePart}>
                  <View style={newStyles.balanceLeft}>
                    <View style={newStyles.balanceIconContainer}>
                      <Text style={newStyles.dollarIcon}>$</Text>
                    </View>
                    <Text style={newStyles.balanceLabel}>Available Balance</Text>
                  </View>
                  <Text style={newStyles.balanceAmount}>${totalBalanceUSD}</Text>
                </View>
              </View>

              {/* Warning Text */}
              <Text style={newStyles.finalWarningText}>
                This action cannot be undone.
              </Text>

              {/* Swipe to Delete */}
              <View style={newStyles.sliderContainer}>
                <SwipeToConfirmSlider
                  onSwipeComplete={handleConfirmDelete}
                  disabled={false}
                  loading={false}
                  text="Swipe to Delete"
                  completedText="Deleting..."
                  customColor={COLORS.neonRed}
                />
              </View>
            </View>
          </Animated.View>
        </PanGestureHandler>
      </Modal>

      {/* Transfer Balance Modal */}
      <TransferBalanceButton
        showOnlyTransferButton={false}
        showCustomWalletInput={true}
        buttonLabel="Transfer Funds"
        externalModalVisible={showTransferModal}
        externalSetModalVisible={setShowTransferModal}
        hideButton={true}
      />
    </>
  );
};

// Styles for the redesigned modal
const newStyles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.white,
  },
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 0,
    paddingBottom: 16,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  plutoImageContainer: {
    marginBottom: 20,
    alignItems: 'center',
  },
  plutoImage: {
    width: 100,
    height: 100,
  },
  combinedSection: {
    backgroundColor: COLORS.brandBlueBg,
    borderRadius: 12,
    width: '100%',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  transferPart: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: 16,
  },
  transferContent: {
    flex: 1,
  },
  transferTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.white,
    marginBottom: 8,
  },
  warningInline: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  warningIconContainer: {
    marginRight: 8,
    marginTop: 2,
  },
  warningInlineText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '400',
    color: 'rgba(255, 255, 255, 0.7)',
    lineHeight: 20,
  },
  separatorLine: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    marginHorizontal: 16,
  },
  balancePart: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  balanceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  balanceIconContainer: {
    width: 28,
    height: 28,
    borderRadius: 18,
    backgroundColor: COLORS.greyMid,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  dollarIcon: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.background,
  },
  balanceLabel: {
    fontSize: 16,
    fontWeight: '400',
    color: COLORS.white,
  },
  balanceAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.white,
  },
  finalWarningText: {
    fontSize: 14,
    fontWeight: '400',
    color: 'rgba(255, 255, 255, 0.6)',
    textAlign: 'center',
    marginBottom: 12,
  },
  sliderContainer: {
    width: '100%',
  },
});

export default DeleteWalletWarningDrawer; 