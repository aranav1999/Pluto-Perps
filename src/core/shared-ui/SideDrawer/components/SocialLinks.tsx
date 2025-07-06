import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';
import { SocialLinksProps } from '../types';

const SocialLinks: React.FC<SocialLinksProps> = ({
  onReview,
  onGetHelp,
  onSocialLink,
}) => {
  const { t } = useTranslation();

  return (
    <View style={styles.bottomSection}>
      <View style={styles.bottomActions}>
        <TouchableOpacity
          style={[styles.bottomButton, styles.reviewButton]}
          onPress={onReview}
          activeOpacity={0.7}>
          <View style={styles.buttonContent}>
            <View style={styles.starIcon}>
              <Text style={styles.starText}>★</Text>
            </View>
            <Text
              style={[styles.bottomButtonText, styles.reviewButtonText]}>
              {t('sideDrawer.rateUs')}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.bottomButton, styles.helpButton]}
          onPress={onGetHelp}
          activeOpacity={0.7}>
          <View style={styles.buttonContent}>
            {/* <Icons.ChatIcon
              width={20}
              height={20}
              color={COLORS.brandPrimary}
            /> */}
            <Text
              style={[styles.bottomButtonText, styles.helpButtonText]}>
              {t('sideDrawer.getHelp')}
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Social Links */}
      <View style={styles.socialLinks}>
        <TouchableOpacity
          style={styles.socialButton}
          onPress={() => onSocialLink('https://x.com/solanaappkit')}>
          <Icons.TwitterIcon
            width={20}
            height={20}
            color={COLORS.brandPrimary}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.socialButton}
          onPress={() =>
            onSocialLink('https://t.me/+Y7PELDpOY2IxNjll')
          }>
          <Icons.TelegramIcon
            width={20}
            height={20}
            color={COLORS.brandPrimary}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.socialButton}
          onPress={() => onSocialLink('https://plutomobile.app/')}>
          <Icons.WebsiteIcon
            width={20}
            height={20}
            color={COLORS.brandPrimary}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default SocialLinks; 