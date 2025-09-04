import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

import { styles } from '../HomeScreen.styles';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';

interface HeaderActionsProps {
  onSend: () => void;
  onReceive: () => void;
  onDeposit: () => void;
}

export const HeaderActions: React.FC<HeaderActionsProps> = ({
  onSend,
  onReceive,
  onDeposit,
}) => {
  const { t } = useTranslation();

  return (
    <View style={[styles.actionButtonsRow, { marginTop: 0, marginBottom: 32 }]}>
      <TouchableOpacity style={styles.actionButton} onPress={onSend}>
        <View style={styles.actionButtonIcon}>
          <View style={styles.actionButtonBorder} />
          <View style={styles.actionButtonSharpShine} />
          <BlurView intensity={10} style={styles.buttonBlurView} />
          <View style={styles.buttonShineContainer}>
            <LinearGradient
              colors={['rgba(255, 255, 255, 0.4)', 'rgba(255, 255, 255, 0.2)', 'rgba(255, 255, 255, 0.05)', 'transparent']}
              locations={[0, 0.3, 0.6, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.7, y: 0.7 }}
              style={styles.buttonShineGradient}
            />
          </View>
          <Icons.new_send width={22} height={22} color={COLORS.white} />
        </View>
        <Text style={styles.actionButtonText}>Send</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={onReceive}>
        <View style={styles.actionButtonIcon}>
          <View style={styles.actionButtonBorder} />
          <View style={styles.actionButtonSharpShine} />
          <BlurView intensity={10} style={styles.buttonBlurView} />
          <View style={styles.buttonShineContainer}>
            <LinearGradient
              colors={['rgba(255, 255, 255, 0.4)', 'rgba(255, 255, 255, 0.2)', 'rgba(255, 255, 255, 0.05)', 'transparent']}
              locations={[0, 0.3, 0.6, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.7, y: 0.7 }}
              style={styles.buttonShineGradient}
            />
          </View>
          <Icons.ReceiveNewIcon width={24} height={24} color={COLORS.white} />
        </View>
        <Text style={styles.actionButtonText}>Receive</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.actionButton}
        onPress={onDeposit}
        activeOpacity={0.8}
      >
        <View style={styles.actionButtonIcon}>
          <View style={styles.actionButtonBorder} />
          <View style={styles.actionButtonSharpShine} />
          <BlurView intensity={10} style={styles.buttonBlurView} />
          <View style={styles.buttonShineContainer}>
            <LinearGradient
              colors={['rgba(255, 255, 255, 0.4)', 'rgba(255, 255, 255, 0.2)', 'rgba(255, 255, 255, 0.05)', 'transparent']}
              locations={[0, 0.3, 0.6, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.7, y: 0.7 }}
              style={styles.buttonShineGradient}
            />
          </View>
          <Icons.DepositIcon width={32} height={32} color={COLORS.white} />
        </View>
        <Text style={styles.actionButtonText}>Deposit</Text>
      </TouchableOpacity>
    </View>
  );
}; 