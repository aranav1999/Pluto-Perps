import React from 'react';
import { View, Text, Modal, TouchableOpacity } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';

interface FlywheelInfoModalProps {
  visible: boolean;
  onClose: () => void;
}

const FlywheelInfoModal: React.FC<FlywheelInfoModalProps> = ({
  visible,
  onClose,
}) => {
  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPressOut={onClose}
      >
        <View style={styles.modalContent}>
          {/* Border effect */}
          <View style={styles.modalBorder} />
          
          {/* Sharp shine effect */}
          <View style={styles.modalSharpShine} />
          
          {/* Glassy blur effect */}
          <BlurView intensity={10} style={styles.modalBlurView} />
          
          {/* Shine container */}
          <View style={styles.modalShineContainer}>
            <LinearGradient
              colors={['rgba(120, 120, 120, 0.3)', 'rgba(80, 80, 80, 0.2)', 'rgba(40, 40, 40, 0.1)', 'transparent']}
              locations={[0, 0.3, 0.6, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.7, y: 0.7 }}
              style={styles.modalShineGradient}
            />
          </View>

          {/* Content */}
          <View style={styles.modalContentInner}>
            {/* Header with icon and title */}
            <View style={styles.header}>
              <Icons.FlywheelTechIcon width={20} height={25} />
              <Text style={styles.title}>Flywheel Tech</Text>
            </View>
            
            {/* Description */}
            <Text style={styles.description}>
              Uses collected trading fees from token launch to auto-buy tokens from the dev's account, showing strong backing and boosting the chart from day one!
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = {
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    paddingHorizontal: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 16,
    backgroundColor: '#00B3FF1F',
    position: 'relative',
    overflow: 'hidden',
  },
  modalBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    pointerEvents: 'none',
  },
  modalSharpShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    pointerEvents: 'none',
  },
  modalBlurView: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
  },
  modalShineContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    overflow: 'hidden',
    pointerEvents: 'none',
  },
  modalShineGradient: {
    position: 'absolute',
    top: -50,
    left: -50,
    right: -50,
    bottom: -50,
  },
  modalContentInner: {
    padding: 20,
    position: 'relative',
    zIndex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    ...TYPOGRAPHY.h3,
    color: COLORS.white,
    marginLeft: 12,
    fontWeight: '600',
  },
  description: {
    ...TYPOGRAPHY.body,
    color: '#FFFFFF99',
    lineHeight: 22,
    fontSize: 15,
  },
};

export default FlywheelInfoModal;
