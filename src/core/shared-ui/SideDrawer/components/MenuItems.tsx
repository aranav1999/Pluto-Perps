import React from 'react';
import { View, Text, TouchableOpacity, Switch } from 'react-native';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';
import { MenuItemsProps } from '../types';

const MenuItems: React.FC<MenuItemsProps> = ({
  onOpenManageWallet,
  onNavigateToExplorer,
  onOpenTokenOptionsDrawer,
  onLanguageToggle,
  currentLanguage,
  onBiometricToggle,
  isBiometricEnabled,
  isBiometricSupported,
  isBiometricTogglePending,
  onOpenSettings,
  onFAQ,
  onInviteFriend,
}) => {
  const { t } = useTranslation();

  return (
    <View style={styles.menuSection}>
      {/* Main Actions */}
      <TouchableOpacity
        style={styles.menuItem}
        onPress={onOpenTokenOptionsDrawer}
        activeOpacity={0.7}>
        <View style={styles.menuLeft}>
          <Icons.RocketIcon width={24} height={24} />
          <Text style={styles.menuText}>{t('sideDrawer.launchToken')}</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.menuItem}
        onPress={onNavigateToExplorer}>
        <View style={styles.menuLeft}>
          <Icons.searchIcon width={24} height={24} color={COLORS.white} />
          <Text style={styles.menuText}>{t('sideDrawer.explorer')}</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.menuItem}
        onPress={onOpenManageWallet}>
        <View style={styles.menuLeft}>
          <Icons.walletIcon width={24} height={24} color={COLORS.white} />
          <Text style={styles.menuText}>{t('sideDrawer.manageWalletText')}</Text>
        </View>
      </TouchableOpacity>

      {/* Settings Section - simplified to Settings and FAQ entries */}
      <View style={styles.settingsSection}>
        <TouchableOpacity
          style={[styles.settingsMenuItem, { paddingHorizontal: 16 }]}
          onPress={onInviteFriend || (() => {})}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <Icons.GiftIcon width={28} height={28} color={COLORS.white}/>
            <Text style={styles.menuText}>Invite a Friend</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.settingsMenuItem}
          onPress={onOpenSettings}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <Icons.SettingsIcon width={22} height={22} color={COLORS.white} />
            <Text style={styles.menuText}>Settings</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.settingsMenuItem}
          onPress={onFAQ}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <Icons.FAQIcon width={22} height={22} color={COLORS.white} />
            <Text style={styles.menuText}>FAQ</Text>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default MenuItems; 