import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';
import { SocialLinksProps } from '../types';

const SocialLinks: React.FC<SocialLinksProps> = ({
  onReview,
  onFAQ,
  onSupport,
  onSocialLink,
  onOpenTwitter,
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
            <Text style={[styles.bottomButtonText, styles.reviewButtonText]}>Review</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.iconGlassButton}
          onPress={onOpenTwitter}
          activeOpacity={0.7}
        >
          <Icons.TwitterIcon width={20} height={20} color={COLORS.white} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.iconGlassButton}
          onPress={() => onSocialLink('https://t.me/+Y7PELDpOY2IxNjll')}
          activeOpacity={0.7}
        >
          <Icons.TelegramIcon width={20} height={20} color={COLORS.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default SocialLinks; 