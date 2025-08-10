import React from 'react';
import { View, Text, TouchableOpacity, Switch } from 'react-native';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';
import { MenuItemsProps } from '../types';

const MenuItems: React.FC<MenuItemsProps> = ({
  onOpenManageWalletDrawer,
  onNavigateToExplorer,
  onOpenTokenOptionsDrawer,
  onLanguageToggle,
  currentLanguage,
  onBiometricToggle,
  isBiometricEnabled,
  isBiometricSupported,
  isBiometricTogglePending,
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
          <Icons.RocketIcon width={20} height={20} color={COLORS.brandBlue} />
          <Text style={styles.launchTokenText}>{t('sideDrawer.launchToken')}</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.menuItem}
        onPress={onNavigateToExplorer}>
        <View style={styles.menuLeft}>
          <Icons.searchIcon width={20} height={20} color={COLORS.white} />
          <Text style={styles.menuText}>{t('sideDrawer.explorer')}</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.menuItem}
        onPress={onOpenManageWalletDrawer}>
        <View style={styles.menuLeft}>
          <Icons.walletIcon width={20} height={20} color={COLORS.white} />
          <Text style={styles.menuText}>{t('sideDrawer.manageWalletText')}</Text>
        </View>
      </TouchableOpacity>

      {/* Settings Section */}
      <View style={styles.settingsSection}>
        {/* Biometric Authentication Toggle - Only show if supported */}
        {isBiometricSupported && (
          <View style={styles.settingsMenuItem}>
            <View style={styles.menuLeft}>
              <Icons.FaceIdIcon width={18} height={18} color={COLORS.white} />
              <Text style={styles.menuText}>{t('sideDrawer.biometricAuth')}</Text>
            </View>
            <Switch
              value={isBiometricEnabled}
              onValueChange={onBiometricToggle}
              trackColor={{
                false: COLORS.borderDarkColor,
                true: COLORS.brandPrimary
              }}
              thumbColor={COLORS.white}
              ios_backgroundColor={COLORS.borderDarkColor}
              style={styles.languageSwitch}
              disabled={isBiometricTogglePending}
            />
          </View>
        )}

        {/* Language Toggle */}
        <View style={styles.settingsMenuItem}>
          <View style={styles.menuLeft}>
            <Icons.WebsiteIcon width={18} height={18} color={COLORS.white} />
            <Text style={styles.menuText}>{t('sideDrawer.language')}</Text>
          </View>
          <View style={styles.languageToggleContainer}>
            <Text style={[styles.languageLabel, { opacity: currentLanguage === 'en' ? 1 : 0.5 }]}>
              EN
            </Text>
            <Switch
              value={currentLanguage === 'zh'}
              onValueChange={onLanguageToggle}
              trackColor={{
                false: COLORS.borderDarkColor,
                true: COLORS.brandPrimary
              }}
              thumbColor={COLORS.white}
              ios_backgroundColor={COLORS.borderDarkColor}
              style={styles.languageSwitch}
            />
            <Text style={[styles.languageLabel, { opacity: currentLanguage === 'zh' ? 1 : 0.5 }]}>
              中文
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

export default MenuItems; 