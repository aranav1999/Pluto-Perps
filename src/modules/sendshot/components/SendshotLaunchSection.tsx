// src/modules/sendshot/components/SendshotLaunchSection.tsx

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Switch,
  Alert,
  Image,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';

import { useSendshot } from '../hooks/useSendshot';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { useAnalytics } from '@/shared/services/analyticsService';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

export interface SendshotLaunchSectionProps {
  containerStyle?: any;
  inputStyle?: any;
  buttonStyle?: any;
  launchButtonLabel?: string;
}

export const SendshotLaunchSection: React.FC<SendshotLaunchSectionProps> = ({
  containerStyle,
  inputStyle,
  buttonStyle,
  launchButtonLabel = 'Launch Token',
}) => {
  const { t } = useTranslation();
  const { solanaWallet } = useAuth();
  const analytics = useAnalytics();
  const { launchToken } = useSendshot();

  // Form state
  const [tokenName, setTokenName] = useState('');
  const [tokenSymbol, setTokenSymbol] = useState('');
  const [description, setDescription] = useState('');
  const [twitter, setTwitter] = useState('');
  const [telegram, setTelegram] = useState('');
  const [website, setWebsite] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [solAmount, setSolAmount] = useState('1');
  const [platform, setPlatform] = useState<'pumpfun' | 'meteora'>('pumpfun');
  
  // Loading and status
  const [isLaunching, setIsLaunching] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  // Request permission on component mount
  useEffect(() => {
    (async () => {
      if (Platform.OS !== 'web') {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert(
            'Permission Required',
            'Please grant permission to access photos to upload token images.',
          );
        }
      }
    })();
  }, []);

  const handleImagePicker = async () => {
    try {
      analytics.trackButtonPress('select_image', 'SendshotLaunchSection');
      
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: false,
      });

      if (!result.canceled && result.assets?.[0]) {
        const selectedImage = result.assets[0];
        setImageUri(selectedImage.uri);
        console.log('[SendshotLaunchSection] Image selected:', selectedImage.uri);
      }
    } catch (error) {
      console.error('[SendshotLaunchSection] Error picking image:', error);
      Alert.alert('Error', 'Failed to select image. Please try again.');
    }
  };

  const handleLaunch = async () => {
    if (!tokenName.trim() || !tokenSymbol.trim() || !description.trim() || !imageUri) {
      Alert.alert('Error', 'Please fill in all required fields and select an image.');
      return;
    }

    if (!solanaWallet?.wallets?.[0]) {
      Alert.alert('Error', 'Please connect your wallet first.');
      return;
    }

    const solAmountNum = parseFloat(solAmount);
    if (isNaN(solAmountNum) || solAmountNum < 0) {
      Alert.alert('Error', 'Please enter a valid SOL amount.');
      return;
    }

    setIsLaunching(true);
    setStatus('Preparing launch...');

    try {
      analytics.trackButtonPress('launch_token', 'SendshotLaunchSection', {
        token_name: tokenName,
        token_symbol: tokenSymbol,
        platform: platform,
        sol_amount: solAmountNum,
      });

      const result = await launchToken({
        tokenName: tokenName.trim(),
        tokenSymbol: tokenSymbol.trim().toUpperCase(),
        description: description.trim(),
        twitter: twitter.trim(),
        telegram: telegram.trim(),
        website: website.trim(),
        imageUri: imageUri,
        solAmount: solAmountNum,
        platform: platform,
        onStatusUpdate: setStatus,
      });

      if (result?.success) {
        Alert.alert(
          'Success!',
          `Token launched successfully!\n\nMint: ${result.mintAddress}\nTransaction: ${result.transactionId}`,
          [
            {
              text: 'OK',
              onPress: () => {
                // Reset form
                setTokenName('');
                setTokenSymbol('');
                setDescription('');
                setTwitter('');
                setTelegram('');
                setWebsite('');
                setImageUri(null);
                setSolAmount('1');
                setStatus(null);
              },
            },
          ]
        );
      } else {
        Alert.alert('Launch Failed', result?.error || 'Unknown error occurred');
      }
    } catch (error: any) {
      console.error('[SendshotLaunchSection] Launch error:', error);
      Alert.alert('Error', error.message || 'Failed to launch token');
    } finally {
      setIsLaunching(false);
    }
  };

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={styles.title}>Launch Token with Sendshot</Text>

      {/* Platform Selection */}
      <View style={styles.platformContainer}>
        <Text style={styles.label}>Platform</Text>
        <View style={styles.platformButtons}>
          <TouchableOpacity
            style={[
              styles.platformButton,
              platform === 'pumpfun' && styles.platformButtonActive,
            ]}
            onPress={() => setPlatform('pumpfun')}
          >
            <Text
              style={[
                styles.platformButtonText,
                platform === 'pumpfun' && styles.platformButtonTextActive,
              ]}
            >
              Pump.fun
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.platformButton,
              platform === 'meteora' && styles.platformButtonActive,
            ]}
            onPress={() => setPlatform('meteora')}
          >
            <Text
              style={[
                styles.platformButtonText,
                platform === 'meteora' && styles.platformButtonTextActive,
              ]}
            >
              Meteora
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Token Name */}
      <View style={styles.inputContainer}>
        <Text style={styles.label}>Token Name *</Text>
        <TextInput
          style={[styles.input, inputStyle]}
          value={tokenName}
          onChangeText={setTokenName}
                     placeholder="e.g., My Awesome Token"
           placeholderTextColor={COLORS.textHint}
          maxLength={32}
        />
      </View>

      {/* Token Symbol */}
      <View style={styles.inputContainer}>
        <Text style={styles.label}>Token Symbol * (Max 9 chars)</Text>
        <TextInput
          style={[styles.input, inputStyle]}
          value={tokenSymbol}
          onChangeText={(text) => setTokenSymbol(text.toUpperCase())}
          placeholder="e.g., MAT"
          placeholderTextColor={COLORS.textHint}
          maxLength={9}
          autoCapitalize="characters"
        />
      </View>

      {/* Description */}
      <View style={styles.inputContainer}>
        <Text style={styles.label}>Description *</Text>
        <TextInput
          style={[styles.input, styles.textArea, inputStyle]}
          value={description}
          onChangeText={setDescription}
          placeholder="Describe your token..."
          placeholderTextColor={COLORS.textHint}
          multiline
          numberOfLines={3}
          maxLength={500}
        />
      </View>

      {/* Social Links */}
      <View style={styles.inputContainer}>
        <Text style={styles.label}>Twitter (Optional)</Text>
        <TextInput
          style={[styles.input, inputStyle]}
          value={twitter}
          onChangeText={setTwitter}
          placeholder="https://twitter.com/yourhandle"
          placeholderTextColor={COLORS.textHint}
          autoCapitalize="none"
          keyboardType="url"
        />
      </View>

      <View style={styles.inputContainer}>
        <Text style={styles.label}>Telegram (Optional)</Text>
        <TextInput
          style={[styles.input, inputStyle]}
          value={telegram}
          onChangeText={setTelegram}
          placeholder="https://t.me/yourgroup"
          placeholderTextColor={COLORS.textHint}
          autoCapitalize="none"
          keyboardType="url"
        />
      </View>

      <View style={styles.inputContainer}>
        <Text style={styles.label}>Website (Optional)</Text>
        <TextInput
          style={[styles.input, inputStyle]}
          value={website}
          onChangeText={setWebsite}
          placeholder="https://yourwebsite.com"
          placeholderTextColor={COLORS.textHint}
          autoCapitalize="none"
          keyboardType="url"
        />
      </View>

      {/* SOL Amount */}
      <View style={styles.inputContainer}>
        <Text style={styles.label}>Initial Buy Amount (SOL)</Text>
        <TextInput
          style={[styles.input, inputStyle]}
          value={solAmount}
          onChangeText={setSolAmount}
          placeholder="1.0"
          placeholderTextColor={COLORS.textHint}
          keyboardType="decimal-pad"
        />
      </View>

      {/* Image Picker */}
      <View style={styles.inputContainer}>
        <Text style={styles.label}>Token Image *</Text>
        <TouchableOpacity style={styles.imagePicker} onPress={handleImagePicker}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.selectedImage} />
          ) : (
            <View style={styles.imagePickerPlaceholder}>
              <Text style={styles.imagePickerText}>Tap to select image</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Status */}
      {status && (
        <View style={styles.statusContainer}>
          <Text style={styles.statusText}>{status}</Text>
        </View>
      )}

      {/* Launch Button */}
      <TouchableOpacity
        style={[styles.launchButton, buttonStyle, isLaunching && styles.launchButtonDisabled]}
        onPress={handleLaunch}
        disabled={isLaunching}
      >
        {isLaunching ? (
          <ActivityIndicator color={COLORS.background} />
        ) : (
          <Text style={styles.launchButtonText}>{launchButtonLabel}</Text>
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
  },
  title: {
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.textDark,
    marginBottom: 20,
    textAlign: 'center',
  },
  platformContainer: {
    marginBottom: 16,
  },
  platformButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  platformButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.greyBorder,
    alignItems: 'center',
  },
  platformButtonActive: {
    backgroundColor: COLORS.brandPrimary,
    borderColor: COLORS.brandPrimary,
  },
  platformButtonText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.textHint,
  },
  platformButtonTextActive: {
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  inputContainer: {
    marginBottom: 16,
  },
  label: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.textDark,
    marginBottom: 8,
  },
  input: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.textDark,
    backgroundColor: COLORS.lightBackground,
    borderWidth: 1,
    borderColor: COLORS.greyBorder,
    borderRadius: 8,
    padding: 12,
    minHeight: 48,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  imagePicker: {
    borderWidth: 1,
    borderColor: COLORS.greyBorder,
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    backgroundColor: COLORS.lightBackground,
  },
  imagePickerPlaceholder: {
    padding: 20,
  },
  imagePickerText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.textHint,
  },
  selectedImage: {
    width: 100,
    height: 100,
    borderRadius: 8,
  },
  statusContainer: {
    marginBottom: 16,
    padding: 12,
    backgroundColor: COLORS.lightBackground,
    borderRadius: 8,
  },
  statusText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.textHint,
    textAlign: 'center',
  },
  launchButton: {
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    minHeight: 52,
    justifyContent: 'center',
  },
  launchButtonDisabled: {
    opacity: 0.6,
  },
  launchButtonText: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },
});

export default SendshotLaunchSection; 