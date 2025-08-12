import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { useUpdates } from '@/shared/hooks/useUpdates';
import COLORS from '@/assets/colors';

interface UpdateNotificationBannerProps {
  position?: 'top' | 'bottom';
  showCloseButton?: boolean;
  onClose?: () => void;
}

export const UpdateNotificationBanner: React.FC<UpdateNotificationBannerProps> = ({
  position = 'top',
  showCloseButton = true,
  onClose,
}) => {
  const {
    isUpdateAvailable,
    isUpdatePending,
    isDownloadingUpdate,
    downloadUpdate,
    applyUpdate,
  } = useUpdates();

  const fadeAnim = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    if (isUpdateAvailable || isUpdatePending) {
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }
  }, [isUpdateAvailable, isUpdatePending, fadeAnim]);

  if (!isUpdateAvailable && !isUpdatePending) {
    return null;
  }

  const handleActionPress = () => {
    if (isUpdateAvailable) {
      downloadUpdate();
    } else if (isUpdatePending) {
      applyUpdate();
    }
  };

  const getActionText = () => {
    if (isDownloadingUpdate) return 'Downloading...';
    if (isUpdateAvailable) return 'Download';
    if (isUpdatePending) return 'Restart';
    return '';
  };

  const getMessage = () => {
    if (isUpdateAvailable) return 'Update available';
    if (isUpdatePending) return 'Update ready to install';
    return '';
  };

  return (
    <Animated.View 
      style={[
        styles.container,
        position === 'bottom' && styles.containerBottom,
        { opacity: fadeAnim }
      ]}
    >
      <View style={styles.content}>
        <View style={styles.messageContainer}>
          <View style={styles.indicator} />
          <Text style={styles.message}>{getMessage()}</Text>
        </View>
        
        <View style={styles.actions}>
          <TouchableOpacity
            style={[
              styles.actionButton,
              isDownloadingUpdate && styles.actionButtonDisabled
            ]}
            onPress={handleActionPress}
            disabled={isDownloadingUpdate}
          >
            <Text style={styles.actionText}>{getActionText()}</Text>
          </TouchableOpacity>
          
          {showCloseButton && (
            <TouchableOpacity
              style={styles.closeButton}
              onPress={onClose}
            >
              <Text style={styles.closeText}>×</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 50,
    left: 16,
    right: 16,
    backgroundColor: COLORS.cardBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.brandPrimary,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
    zIndex: 1000,
  },
  containerBottom: {
    top: 'auto',
    bottom: 100,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
  },
  messageContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  indicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.brandPrimary,
    marginRight: 12,
  },
  message: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionButton: {
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    marginRight: 8,
  },
  actionButtonDisabled: {
    backgroundColor: COLORS.textSecondary,
  },
  actionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  closeButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.textSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 20,
  },
});

export default UpdateNotificationBanner;
