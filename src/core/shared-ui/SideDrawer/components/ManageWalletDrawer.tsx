import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';
import { ManageWalletDrawerProps } from '../types';
import { BaseDrawer } from '@/shared/components/drawers/BaseDrawer';

const ManageWalletDrawer: React.FC<ManageWalletDrawerProps> = ({
  isVisible,
  onClose,
  onExportWallet,
  onDeleteWallet,
  onDeletePerpsAccount,
}) => {
  const { t } = useTranslation();

  const handleDeleteWallet = () => {
    // Instead of showing alert, trigger the delete warning drawer
    onDeleteWallet?.();
  };

  const handleDeletePerpsAccount = () => {
    onDeletePerpsAccount?.();
  };

  return (
    <BaseDrawer
      visible={isVisible}
      onClose={onClose}
      title={t('sideDrawer.manageWallet.title')}
      height={'auto'}
      showHandle={true}
      allowDragToClose={true}
      allowBackdropClose={true}>
      
      <View style={styles.tokenOptionsContent}>
        <Text style={styles.tokenOptionsSubtitle}>
          {t('sideDrawer.manageWallet.subtitle')}
        </Text>

        {/* Export Wallet Option */}
        <TouchableOpacity
          style={styles.tokenOption}
          onPress={() => {
            console.log('Export Wallet option pressed');
            onExportWallet?.();
          }}
          activeOpacity={0.6}>
          <View style={styles.tokenOptionLeft}>
            <View style={styles.tokenOptionIcon}>
              <Icons.walletIcon width={22} height={22} color={COLORS.brandBlue} />
            </View>
            <View style={styles.tokenOptionInfo}>
              <Text style={styles.tokenOptionTitle}>{t('sideDrawer.manageWallet.exportWallet.title')}</Text>
              <Text style={styles.tokenOptionDescription}>
                {t('sideDrawer.manageWallet.exportWallet.description')}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Delete Perps Account Option */}
        <TouchableOpacity
          style={[styles.tokenOption, { borderColor: 'rgba(251, 146, 60, 0.3)' }]}
          onPress={handleDeletePerpsAccount}
          activeOpacity={0.6}>
          <View style={styles.tokenOptionLeft}>
            <View style={[styles.tokenOptionIcon, { backgroundColor: 'rgba(251, 146, 60, 0.15)' }]}>
              <Icons.LogoutIcon width={22} height={22} color="#FB923C" />
            </View>
            <View style={styles.tokenOptionInfo}>
              <Text style={[styles.tokenOptionTitle, { color: '#FB923C' }]}>
                {t('sideDrawer.manageWallet.deletePerpsAccount.title')}
              </Text>
              <Text style={styles.tokenOptionDescription}>
                {t('sideDrawer.manageWallet.deletePerpsAccount.description')}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Delete Wallet Option */}
        <TouchableOpacity
          style={[styles.tokenOption, { borderColor: 'rgba(239, 68, 68, 0.3)' }]}
          onPress={handleDeleteWallet}
          activeOpacity={0.6}>
          <View style={styles.tokenOptionLeft}>
            <View style={[styles.tokenOptionIcon, { backgroundColor: 'rgba(239, 68, 68, 0.15)' }]}>
              <Icons.TrashIcon width={22} height={22} color="#EF4444" />
            </View>
            <View style={styles.tokenOptionInfo}>
              <Text style={[styles.tokenOptionTitle, { color: '#EF4444' }]}>
                {t('sideDrawer.manageWallet.deleteWallet.title')}
              </Text>
              <Text style={styles.tokenOptionDescription}>
                {t('sideDrawer.manageWallet.deleteWallet.description')}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      </View>
    </BaseDrawer>
  );
};

export default ManageWalletDrawer; 