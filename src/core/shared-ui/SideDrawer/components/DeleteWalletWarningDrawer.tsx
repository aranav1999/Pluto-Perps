import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Animated,
  ScrollView,
  Alert,
} from 'react-native';
import { PanGestureHandler } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';
import TransferBalanceButton from '@/core/profile/components/transfer-balance-button/transferBalanceButton';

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
  const { t } = useTranslation();

  const handleConfirmDelete = () => {
    Alert.alert(
      t('sideDrawer.deleteWarning.finalConfirmation.title'),
      t('sideDrawer.deleteWarning.finalConfirmation.message'),
      [
        {
          text: t('sideDrawer.deleteWarning.finalConfirmation.cancel'),
          style: 'cancel',
        },
        {
          text: t('sideDrawer.deleteWarning.finalConfirmation.confirm'),
          style: 'destructive',
          onPress: () => {
            onConfirmDelete();
          },
        },
      ],
      { cancelable: true }
    );
  };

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

          {/* Content */}
          <ScrollView 
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 20 }}
            showsVerticalScrollIndicator={false}>
            
            {/* Warning Header */}
            <View style={{ alignItems: 'center', marginBottom: 24 }}>
              <View style={{
                width: 60,
                height: 60,
                borderRadius: 30,
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                justifyContent: 'center',
                alignItems: 'center',
                marginBottom: 16,
              }}>
                <Icons.TrashIcon width={28} height={28} color="#EF4444" />
              </View>
              
              <Text style={{
                fontSize: 24,
                fontWeight: '700',
                color: '#EF4444',
                textAlign: 'center',
                marginBottom: 8,
              }}>
                {t('sideDrawer.deleteWarning.title')}
              </Text>
              
              <Text style={{
                fontSize: 16,
                color: COLORS.greyMid,
                textAlign: 'center',
                lineHeight: 22,
              }}>
                {t('sideDrawer.deleteWarning.subtitle')}
              </Text>
            </View>

            {/* Warning Message */}
            <View style={{
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              borderWidth: 1,
              borderColor: 'rgba(239, 68, 68, 0.3)',
              borderRadius: 12,
              padding: 16,
              marginBottom: 24,
            }}>
              <Text style={{
                fontSize: 16,
                fontWeight: '600',
                color: '#EF4444',
                marginBottom: 8,
              }}>
                ⚠️ {t('sideDrawer.deleteWarning.warningTitle')}
              </Text>
              <Text style={{
                fontSize: 14,
                color: COLORS.white,
                lineHeight: 20,
              }}>
                {t('sideDrawer.deleteWarning.warningMessage')}
              </Text>
            </View>

            {/* Transfer Section */}
            <View style={{
              backgroundColor: COLORS.lightBackground,
              borderRadius: 16,
              padding: 20,
              marginBottom: 24,
            }}>
              <Text style={{
                fontSize: 18,
                fontWeight: '600',
                color: COLORS.white,
                marginBottom: 12,
              }}>
                {t('sideDrawer.deleteWarning.transferSection.title')}
              </Text>
              
              <Text style={{
                fontSize: 14,
                color: COLORS.greyMid,
                marginBottom: 16,
                lineHeight: 20,
              }}>
                {t('sideDrawer.deleteWarning.transferSection.description')}
              </Text>

              {/* Transfer Button */}
              <TransferBalanceButton
                showOnlyTransferButton={true}
                showCustomWalletInput={true}
                buttonLabel={t('sideDrawer.deleteWarning.transferButton')}
              />
            </View>

            {/* Action Buttons */}
            <View style={{
              flexDirection: 'row',
              gap: 12,
              marginTop: 'auto',
              paddingBottom: 20,
            }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  backgroundColor: COLORS.lightBackground,
                  paddingVertical: 16,
                  borderRadius: 12,
                  alignItems: 'center',
                }}
                onPress={onClose}
                activeOpacity={0.7}>
                <Text style={{
                  fontSize: 16,
                  fontWeight: '600',
                  color: COLORS.white,
                }}>
                  {t('common.cancel')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  flex: 1,
                  backgroundColor: '#EF4444',
                  paddingVertical: 16,
                  borderRadius: 12,
                  alignItems: 'center',
                }}
                onPress={handleConfirmDelete}
                activeOpacity={0.7}>
                <Text style={{
                  fontSize: 16,
                  fontWeight: '600',
                  color: COLORS.white,
                }}>
                  {t('sideDrawer.deleteWarning.deleteButton')}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </Animated.View>
      </PanGestureHandler>
    </Modal>
  );
};

export default DeleteWalletWarningDrawer; 