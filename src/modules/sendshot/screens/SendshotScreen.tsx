// src/modules/sendshot/screens/SendshotScreen.tsx

import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';

import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import SwipeableButton from '../components/SwipeableButton';
import { useSendshot } from '../hooks/useSendshot';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { useAnalytics } from '@/shared/services/analyticsService';
import { SERVER_URL } from '@env';
import { useAppNavigation } from '@/shared/hooks';

export default function SendshotScreen() {
  const { t } = useTranslation();
  const navigation = useAppNavigation();
  const analytics = useAnalytics();
  const { solanaWallet } = useAuth();
  const { launchTokenFrontendSigned } = useSendshot();
  const launchInProgressRef = useRef(false);

  // Form state
  const [tokenName, setTokenName] = useState('');
  const [tokenSymbol, setTokenSymbol] = useState('');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState('');
  const [twitter, setTwitter] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [useFlywheel, setUseFlywheel] = useState(false);

  // Upload + launch state
  const [isLaunching, setIsLaunching] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [uploadResponse, setUploadResponse] = useState<string | null>(null);
  const [launchPayload, setLaunchPayload] = useState<{
    tokenName: string;
    tokenSymbol: string;
    description: string;
    twitter: string;
    website: string;
  } | null>(null);

  useEffect(() => {
    (async () => {
      if (Platform.OS !== 'web') {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Required', 'Please grant permission to access photos to upload token images.');
        }
      }
    })();
  }, []);

  useEffect(() => {
    const actuallyLaunch = async () => {
      if (!launchPayload || !uploadResponse || launchInProgressRef.current) return;
      launchInProgressRef.current = true;
      try {
        const result = await launchTokenFrontendSigned({
          ...launchPayload,
          platform: 'meteora',
          imageUri: `https://ipfs.io/ipfs/${uploadResponse}`,
          onStatusUpdate: setStatus,
        });

        if (result?.success) {
          Alert.alert(
            'Success!',
            `Token launched successfully!\n\nMint: ${result.mintAddress}\nTransaction: ${result.transactionId}`,
            [{ text: 'OK', onPress: () => navigation.goBack() }],
          );
        } else {
          Alert.alert('Launch Failed', result?.error || 'Unknown error occurred');
        }
      } catch (e: any) {
        Alert.alert('Error', e?.message || 'Failed to launch token');
      } finally {
        setIsLaunching(false);
        setLaunchPayload(null);
        launchInProgressRef.current = false;
      }
    };
    if (uploadResponse && launchPayload) {
      actuallyLaunch();
    }
  }, [uploadResponse, launchPayload, launchTokenFrontendSigned, navigation]);

  const handlePickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: false,
      });
      if (!result.canceled && result.assets?.[0]) {
        setImageUri(result.assets[0].uri);
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to select image. Please try again.');
    }
  };

  const handleLaunch = async () => {
    if (!tokenName.trim() || !tokenSymbol.trim() || !description.trim() || !imageUri) {
      Alert.alert('Error', 'Please fill in all required fields and provide an image.');
      return;
    }
    if (!solanaWallet?.wallets?.[0]) {
      Alert.alert('Error', 'Please connect your wallet first.');
      return;
    }

    analytics.trackButtonPress('launch_token', 'SendshotScreen', {
      token_name: tokenName,
      token_symbol: tokenSymbol,
      platform: 'meteora',
      use_flywheel: useFlywheel,
    });

    setIsLaunching(true);
    setStatus('Preparing launch...');
    try {
      const presignedUrlResponse = await fetch(`${SERVER_URL}/api/sendshot/get-presigned-pinata-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!presignedUrlResponse.ok) throw new Error('Failed to get presigned URL');
      const presignedUrlData = await presignedUrlResponse.json();
      if (!presignedUrlData.success || !presignedUrlData.data?.url) throw new Error('Invalid presigned URL response');

      const formData = new FormData();
      formData.append('file', {
        uri: imageUri,
        type: 'image/jpeg',
        name: 'token-image.jpg',
      } as any);

      const uploadResult = await fetch(presignedUrlData.data.url, {
        method: 'POST',
        body: formData,
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (!uploadResult.ok) throw new Error(`Upload failed: ${uploadResult.status}`);
      const uploadData = await uploadResult.json();
      const ipfsHash = uploadData.data?.cid || uploadData.IpfsHash || uploadData.ipfsHash || uploadData.cid;
      if (!ipfsHash) throw new Error('No IPFS hash received from upload');

      setUploadResponse(ipfsHash);
      setLaunchPayload({
        tokenName: tokenName.trim(),
        tokenSymbol: tokenSymbol.trim().toUpperCase(),
        description: description.trim(),
        twitter: twitter.trim(),
        website: website.trim(),
      });
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to prepare for launch');
      setIsLaunching(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.sheetHeader}>
        <View style={styles.grabber} />
        <Text style={styles.title}>Launch Token</Text>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        <View style={styles.topRow}>
          <TouchableOpacity onPress={handlePickImage} style={styles.avatarBtn} activeOpacity={0.8}>
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={styles.avatarImg} />
            ) : (
              <Icons.GalleryIcon width={32} height={32} color={COLORS.white} />
            )}
            <View style={styles.editBadge}>
              <Icons.EditIcon width={14} height={14} color={COLORS.white} />
            </View>
          </TouchableOpacity>

          <View style={{ flex: 1 }}>
            <Text style={styles.labelSmall}>TOKEN</Text>
            <TextInput
              style={styles.nameInput}
              placeholder="Name"
              placeholderTextColor={COLORS.textHint}
              value={tokenName}
              onChangeText={setTokenName}
            />
          </View>
        </View>

        <View style={styles.socialRow}>
          <View style={styles.socialItem}>
            <Icons.WebsiteIcon width={18} height={18} color={COLORS.white} />
            <TextInput
              style={styles.socialInput}
              placeholder="Website"
              placeholderTextColor={COLORS.textHint}
              value={website}
              onChangeText={setWebsite}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <View style={styles.socialItem}>
            <Icons.TwitterIcon width={18} height={18} color={COLORS.white} />
            <TextInput
              style={styles.socialInput}
              placeholder="Twitter"
              placeholderTextColor={COLORS.textHint}
              value={twitter}
              onChangeText={setTwitter}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
        </View>

        <View style={styles.descriptionBox}>
          <TextInput
            style={styles.descriptionInput}
            placeholder="Add a description..."
            placeholderTextColor={COLORS.textHint}
            value={description}
            onChangeText={setDescription}
            multiline
          />
        </View>

        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Icons.FlywheelTechIcon width={15} height={20} />
            <Text style={styles.rowLabel}>Flywheel Tech</Text>
            <TouchableOpacity activeOpacity={0.7}>
              <Icons.infoIcon width={16} height={16} color={COLORS.textHint} />
            </TouchableOpacity>
          </View>
          <Switch value={useFlywheel} onValueChange={setUseFlywheel} />
        </View>

        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Icons.CreatorFeeIcon width={20} height={20} />
            <Text style={styles.rowLabel}>Creator fee</Text>
          </View>
          <Text style={styles.feeValue}>0.32%</Text>
        </View>

        <View style={{ marginTop: 24 }}>
          <SwipeableButton
            onSwipeComplete={handleLaunch}
            disabled={isLaunching}
            loading={isLaunching}
            text="Swipe to Launch"
            completedText="Launching..."
            style={{ backgroundColor: COLORS.lightBackground }}
          >
            <Icons.arrowRIght width={28} height={28} color={COLORS.brandPrimary} />
          </SwipeableButton>
          {status ? (
            <View style={{ marginTop: 12, alignItems: 'center' }}>
              <Text style={{ color: COLORS.textHint }}>{status}</Text>
            </View>
          ) : null}
          <View style={styles.poweredBy}>
            <Text style={styles.poweredText}>powered by </Text>
            <Icons.WebsiteIcon width={16} height={16} color={COLORS.brandPrimary} />
            <Text style={[styles.poweredText, { marginLeft: 6 }]}>SendShot</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  sheetHeader: {
    paddingTop: 8,
    paddingBottom: 16,
    alignItems: 'center',
  },
  grabber: {
    width: 64,
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.lighterBackground,
    marginBottom: 8,
  },
  title: {
    fontSize: TYPOGRAPHY.size.xxl || 24,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 20,
  },
  avatarBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.lightBackground,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    position: 'relative',
  },
  avatarImg: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  editBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: COLORS.brandBlue,
    borderRadius: 12,
    padding: 4,
    borderWidth: 2,
    borderColor: COLORS.background,
  },
  labelSmall: {
    color: COLORS.textHint,
    fontSize: 12,
    marginBottom: 4,
  },
  nameInput: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: 'bold',
  },
  socialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 16,
  },
  socialItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  socialInput: {
    flex: 1,
    marginLeft: 8,
    color: COLORS.textHint,
  },
  descriptionBox: {
    borderRadius: 16,
    backgroundColor: COLORS.lightBackground,
    minHeight: 120,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 24,
  },
  descriptionInput: {
    color: COLORS.textHint,
    fontSize: 14,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  rowLabel: {
    color: COLORS.white,
    marginLeft: 8,
    marginRight: 8,
  },
  feeValue: {
    color: COLORS.brandBlue,
    fontWeight: '600',
  },
  poweredBy: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    backgroundColor: 'transparent',
  },
  poweredText: {
    color: COLORS.textHint,
    fontSize: 12,
  },
});