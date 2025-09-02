import React from 'react';
import { View, Text, TouchableOpacity, Animated, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useWalletCustomizationRedux } from '@/shared/hooks';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';
import { WalletHeaderProps } from '../types';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';

// Emoji images from sendEmojis folder
const SEND_EMOJI_IMAGES = [
  require('@/assets/images/sendEmojis/Frame 1707480516.png'),
  require('@/assets/images/sendEmojis/Frame 1707480517.png'),
  require('@/assets/images/sendEmojis/Frame 1707480518.png'),
  require('@/assets/images/sendEmojis/Frame 1707480519.png'),
  require('@/assets/images/sendEmojis/Frame 1707480520.png'),
  require('@/assets/images/sendEmojis/Frame 1707480521.png'),
  require('@/assets/images/sendEmojis/Frame 1707480522.png'),
  require('@/assets/images/sendEmojis/Frame 1707480523.png'),
  require('@/assets/images/sendEmojis/Frame 1707480524.png'),
  require('@/assets/images/sendEmojis/Frame 1707480525.png'),
  require('@/assets/images/sendEmojis/Frame 1707480526.png'),
  require('@/assets/images/sendEmojis/Frame 1707480527.png'),
  require('@/assets/images/sendEmojis/Frame 1707480528.png'),
  require('@/assets/images/sendEmojis/Frame 1707480531.png'),
  require('@/assets/images/sendEmojis/Frame 1707480532.png'),
];

type WalletHeaderNavigationProp = NativeStackNavigationProp<RootStackParamList>;

const WalletHeader: React.FC<WalletHeaderProps> = ({
  walletAddress,
  displayTotalValue,
  onCopyAddress,
  isCopied,
  copyIconOpacity,
  checkIconOpacity,
  checkIconScale,
  copyIconScale,
  buttonBackgroundOpacity,
  copyIconRotation,
  checkIconRotation,
  onClose,
}) => {
  const { t } = useTranslation();
  const navigation = useNavigation<WalletHeaderNavigationProp>();
  const { walletCustomization, isReady } = useWalletCustomizationRedux(walletAddress);

  const formatWalletAddress = (address: string | null) => {
    if (!address) return 'No address';
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  };

  const handleWalletPress = () => {
    // Close the side drawer if onClose is provided
    if (onClose) {
      onClose();
    }
    navigation.navigate('WalletCustomizeScreen');
  };

  // Show default values until data is ready
  const displayName = isReady ? walletCustomization.walletName : 'My Wallet';
  
  // Get wallet display content
  const getWalletDisplay = () => {
    const walletEmoji = walletCustomization.walletEmoji;
    
    // If it's an image emoji (starts with 'emoji_'), return the image
    if (walletEmoji && walletEmoji.startsWith('emoji_')) {
      const emojiIndex = parseInt(walletEmoji.replace('emoji_', ''), 10);
      return { type: 'image', index: emojiIndex };
    }
    
    // Otherwise return the emoji text
    return { type: 'emoji', emoji: walletEmoji || '😀' };
  };

  return (
    <View style={styles.headerSection}>
      <TouchableOpacity style={styles.walletCircle} onPress={handleWalletPress} activeOpacity={0.7}>
        {/* Inner subtle dark layer */}
        <View style={styles.walletCircleInner} />

        {/* Bottom gradient: 180deg, transparent to rgba(148,148,148,0.4) */}
        <LinearGradient
          colors={['rgba(102,102,102,0)', 'rgba(148,148,148,0.4)']}
          start={{ x: 0.5, y: 0.0 }}
          end={{ x: 0.5, y: 1.0 }}
          style={styles.walletBgGradientBottom}
        />

        {/* Top feather gradient: 180deg, rgba(102,102,102,0.2) to transparent at ~33% */}
        <LinearGradient
          colors={['rgba(102,102,102,0.2)', 'rgba(102,102,102,0)']}
          locations={[0, 0.3269]}
          start={{ x: 0.5, y: 0.0 }}
          end={{ x: 0.5, y: 1.0 }}
          style={styles.walletBgGradientTop}
        />

        {/* Diagonal shine border using gradient overlay (approximate border-image-source) */}
        <LinearGradient
          colors={['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']}
          start={{ x: 0.0, y: 0.0 }}
          end={{ x: 0.9, y: 0.6 }}
          style={styles.walletShineDiagonal}
        />

        {(() => {
          const displayContent = getWalletDisplay();
          if (displayContent.type === 'image') {
            return (
              <Image 
                source={SEND_EMOJI_IMAGES[displayContent.index]} 
                style={styles.walletEmojiImage}
              />
            );
          } else {
            return <Text style={styles.walletEmoji}>{displayContent.emoji}</Text>;
          }
        })()}
      </TouchableOpacity>

      <TouchableOpacity onPress={handleWalletPress} activeOpacity={0.7}>
        <Text style={styles.walletTitle}>{displayName}</Text>
      </TouchableOpacity>
      <Text style={styles.walletBalance}>
        ${displayTotalValue.toFixed(2)}
      </Text>

      <View style={styles.addressContainer}>
        <Text style={styles.walletAddress}>
          {formatWalletAddress(walletAddress)}
        </Text>
        <TouchableOpacity
          onPress={onCopyAddress}
          style={styles.copyButton}
          activeOpacity={0.7}>
          <View style={styles.copyButtonContainer}>
            <Animated.View
              style={[
                styles.copyButtonBackground,
                {
                  opacity: buttonBackgroundOpacity,
                },
              ]}
            />
            <Animated.View
              style={{
                position: 'absolute',
                opacity: copyIconOpacity,
                transform: [
                  { scale: copyIconScale },
                  {
                    rotate: copyIconRotation.interpolate({
                      inputRange: [0, 1, 2],
                      outputRange: ['0deg', '180deg', '360deg']
                    })
                  }
                ],
              }}>
              <Icons.copyIcon
                width={16}
                height={16}
                color={COLORS.white}
              />
            </Animated.View>
            <Animated.View
              style={{
                position: 'absolute',
                opacity: checkIconOpacity,
                transform: [
                  { scale: checkIconScale },
                  {
                    rotate: checkIconRotation.interpolate({
                      inputRange: [0, 1, 2],
                      outputRange: ['0deg', '360deg', '720deg']
                    })
                  }
                ],
              }}>
              <Icons.CheckIcon width={16} height={16} color="#22C55E" />
            </Animated.View>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default WalletHeader; 