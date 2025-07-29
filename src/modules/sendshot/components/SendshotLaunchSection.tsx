// src/modules/sendshot/components/SendshotLaunchSection.tsx

import React, { useState, useEffect, useRef } from 'react';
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
import { SERVER_URL } from '@env';

import { useSendshot } from '../hooks/useSendshot';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { useAnalytics } from '@/shared/services/analyticsService';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { useUpload } from "pinata-expo-hooks";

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
  const { launchTokenFrontendSigned } = useSendshot();
  const launchInProgressRef = useRef(false);

  // Form state
  const [tokenName, setTokenName] = useState('');
  const [tokenSymbol, setTokenSymbol] = useState('');
  const [description, setDescription] = useState('');
  const [twitter, setTwitter] = useState('');
  const [telegram, setTelegram] = useState('');
  const [website, setWebsite] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [solAmount, setSolAmount] = useState('1');
  const [platform, setPlatform] = useState<'pumpfun' | 'meteora'>('pumpfun');

  const SENDSHOT_API_BASE_URL = 'https://sendhsot-minter-peand.ondigitalocean.app';

  const {
    upload, // Method to upload a file using a presigned URL
    progress, // Progress state as integer
    loading, // Boolean uploading state
    uploadResponse, // File ID used to fetch the file info server side
    error, // Error state
    pause, // Pause upload method
    resume, // Resume upload method
    cancel, // Cancel current upload method
  } = useUpload();
  
  const [launchPayload, setLaunchPayload] = useState<{
    tokenName: string;
    tokenSymbol: string;
    description: string;
    twitter: string;
    telegram: string;
    website: string;
    solAmount: number;
    platform: 'pumpfun' | 'meteora';
  } | null>(null);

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

  useEffect(() => {
    const launch = async () => {
      if (!launchPayload || !uploadResponse || launchInProgressRef.current) {
        return;
      }

      launchInProgressRef.current = true;

      try {
        const result = await launchTokenFrontendSigned({
          ...launchPayload,
          imageUri: `https://ipfs.io/ipfs/${uploadResponse}`,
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
                  setImageUrlInput('');
                  setSolAmount('1');
                  setStatus(null);
                },
              },
            ],
          );
        } else {
          Alert.alert('Launch Failed', result?.error || 'Unknown error occurred');
        }
      } catch (error: any) {
        console.error('[SendshotLaunchSection] Launch error:', error);
        Alert.alert('Error', error.message || 'Failed to launch token');
      } finally {
        setIsLaunching(false);
        setLaunchPayload(null);
        launchInProgressRef.current = false;
      }
    };
    if (uploadResponse && launchPayload) {
      launch();
    }
  }, [uploadResponse, launchPayload]);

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

  const effectiveImageUri = imageUrlInput.trim() || imageUri;

  const handleLaunch = async () => {
    if (!tokenName.trim() || !tokenSymbol.trim() || !description.trim() || !effectiveImageUri) {
      Alert.alert('Error', 'Please fill in all required fields and provide an image.');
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

      console.log('[SendshotLaunchSection] Uploading image to Pinata...');

      const presignedUrl = await fetch(`${SERVER_URL}/api/sendshot/get-presigned-pinata-url`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      console.log('[SendshotLaunchSection] Presigned URL');

      const presignedUrlData = await presignedUrl.json();

      console.log('[SendshotLaunchSection] Presigned URL data:', presignedUrlData);

      setLaunchPayload({
        tokenName: tokenName.trim(),
        tokenSymbol: tokenSymbol.trim().toUpperCase(),
        description: description.trim(),
        twitter: twitter.trim(),
        telegram: telegram.trim(),
        website: website.trim(),
        solAmount: solAmountNum,
        platform,
      });

      await upload(imageUri!, 'public', presignedUrlData.data);
    } catch (error: any) {
      console.error('[SendshotLaunchSection] Launch preparation error:', error);
      Alert.alert('Error', error.message || 'Failed to prepare for launch');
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

      {/* Image URL Input */}
      <View style={styles.inputContainer}>
        <Text style={styles.label}>Image URL (Optional)</Text>
        <TextInput
          style={[styles.input, inputStyle]}
          value={imageUrlInput}
          onChangeText={setImageUrlInput}
          placeholder="https://example.com/image.png"
          placeholderTextColor={COLORS.textHint}
          autoCapitalize="none"
          keyboardType="url"
        />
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
    backgroundColor: COLORS.background, // Use theme background
  },
  title: {
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    marginBottom: 24,
    textAlign: 'center',
  },
  platformContainer: {
    marginBottom: 20,
  },
  platformButtons: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: COLORS.lighterBackground, // Use theme color
    borderRadius: 10,
    padding: 4,
  },
  platformButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  platformButtonActive: {
    backgroundColor: COLORS.brandBlue,
  },
  platformButtonText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.greyLight,
  },
  platformButtonTextActive: {
    color: COLORS.white,
  },
  inputContainer: {
    marginBottom: 16,
  },
  label: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.greyLight,
    marginBottom: 8,
  },
  input: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.white,
    backgroundColor: COLORS.lightBackground, // Use theme color
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor, // Use theme border color
    borderRadius: 10,
    padding: 14,
    minHeight: 50,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  imagePicker: {
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor, // Use theme border color
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
    backgroundColor: COLORS.lightBackground, // Use theme color
    marginBottom: 12,
  },
  imagePickerPlaceholder: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePickerText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.greyMid,
  },
  selectedImage: {
    width: 100,
    height: 100,
    borderRadius: 8,
  },
  statusContainer: {
    marginBottom: 16,
    padding: 12,
    backgroundColor: COLORS.lightBackground, // Use theme color
    borderRadius: 10,
  },
  statusText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.greyLight,
    textAlign: 'center',
  },
  launchButton: {
    backgroundColor: COLORS.brandBlue,
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
    minHeight: 52,
    justifyContent: 'center',
    shadowColor: COLORS.brandBlue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },
  launchButtonDisabled: {
    backgroundColor: COLORS.brandPurple, // Use a theme color for disabled state
    opacity: 0.8,
  },
  launchButtonText: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },
});

export default SendshotLaunchSection; 