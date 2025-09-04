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
  Image,
  Platform,
  ScrollView,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { SERVER_URL } from '@env';

import { useSendshot } from '../hooks/useSendshot';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { useAnalytics } from '@/shared/services/analyticsService';
import { useToast } from '@/shared/contexts/ToastContext';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
// Removed pinata-expo-hooks import - now using sendshot.ag direct upload
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Icons from '@/assets/svgs';
import SwipeableButton from './SwipeableButton';
import { SwipeToConfirmSlider } from '@/modules/swap/components/SwipeToConfirmSlider';
import { useLaunchedTokens } from '@/shared/hooks';
import FlywheelInfoModal from './FlywheelInfoModal';

export interface SendshotLaunchSectionProps {
  containerStyle?: any;
  inputStyle?: any;
  buttonStyle?: any;
  launchButtonLabel?: string;
  onClose?: () => void;
  useSwipeToConfirmSlider?: boolean;
  showFlywheelRow?: boolean;
  hideDashedMedia?: boolean;
  hideHeader?: boolean;
  contentHorizontalPadding?: number; // controls outer horizontal padding around content
}

export const SendshotLaunchSection: React.FC<SendshotLaunchSectionProps> = ({
  containerStyle,
  inputStyle,
  buttonStyle,
  launchButtonLabel = 'Swipe to Create',
  onClose,
  useSwipeToConfirmSlider = false,
  showFlywheelRow = true,
  hideDashedMedia = true,
  hideHeader = false,
  contentHorizontalPadding = 24,
}) => {
  const { t } = useTranslation();
  const { solanaWallet } = useAuth();
  const analytics = useAnalytics();
  const { launchTokenFrontendSigned } = useSendshot();
  const { showToast } = useToast();
  const launchInProgressRef = useRef(false);
  const { handleTokenLaunched } = useLaunchedTokens();

  // Form state
  const [tokenName, setTokenName] = useState('');
  const [tokenSymbol, setTokenSymbol] = useState('');
  const [description, setDescription] = useState('');
  const [twitter, setTwitter] = useState('');
  const [telegram, setTelegram] = useState('');
  const [website, setWebsite] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [useFlywheel, setUseFlywheel] = useState(true);
  const [showFlywheelInfoModal, setShowFlywheelInfoModal] = useState(false);
  // Remove solAmount state
  // const [solAmount, setSolAmount] = useState('1');

  const SENDSHOT_API_BASE_URL = 'https://api.sendshot.ag';

  // Custom upload state management for sendshot.ag
  const [progress, setProgress] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [uploadResponse, setUploadResponse] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [launchPayload, setLaunchPayload] = useState<{
    tokenName: string;
    tokenSymbol: string;
    description: string;
    twitter: string;
    telegram: string;
    website: string;
    // solAmount: number; // Remove this line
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
          showToast('Permission required to access photos for token images', true);
        }
      }
    })();
  }, [showToast]);

  useEffect(() => {
    const launch = async () => {
      if (!launchPayload || !uploadResponse || launchInProgressRef.current) {
        return;
      }

      launchInProgressRef.current = true;

      try {
        const result = await launchTokenFrontendSigned({
          ...launchPayload,
          platform: 'meteora',
          imageUri: `https://ipfs.io/ipfs/${uploadResponse}`,
          onStatusUpdate: setStatus,
        });

        if (result?.success) {
          // Persist launched token so it appears in "My Launched Tokens"
          try {
            const lp = launchPayload!; // guarded earlier in this scope
            const mintAddress = result.mintAddress ?? '';
            const transactionId = result.transactionId ?? '';
            if (mintAddress && transactionId) {
              await handleTokenLaunched({
                mint: mintAddress,
                txSignature: transactionId,
                metadataUri: `https://ipfs.io/ipfs/${uploadResponse}`,
                tokenName: lp.tokenName,
                tokenSymbol: lp.tokenSymbol,
                description: lp.description,
                twitter: lp.twitter,
                telegram: lp.telegram,
                website: lp.website,
                imageUri: `https://ipfs.io/ipfs/${uploadResponse}`,
                // Use 1e6 so estimatedPrice = 1 (arbitrary initial value)
                solAmount: 1_000_000,
              });
            } else {
              console.warn('[SendshotLaunchSection] Missing mintAddress or transactionId; skipping persist.');
            }
          } catch (persistError) {
            console.warn('[SendshotLaunchSection] Failed to persist launched token:', persistError);
          }

          showToast(
            `Token launched successfully! Mint: ${result.mintAddress}`,
            false,
            true
          );
          
          // Reset form
          setTokenName('');
          setTokenSymbol('');
          setDescription('');
          setTwitter('');
          setTelegram('');
          setWebsite('');
          setImageUri(null);
          setImageUrlInput('');
          setStatus(null);
        } else {
          showToast(result?.error || 'Unknown error occurred', true);
        }
      } catch (error: any) {
        console.error('[SendshotLaunchSection] Launch error:', error);
        showToast(error.message || 'Failed to launch token', true);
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
      showToast('Failed to select image. Please try again.', true);
    }
  };

  const effectiveImageUri = imageUrlInput.trim() || imageUri;

  const handleLaunch = async () => {
    const missingFields = [];
    if (!tokenName.trim()) {
      missingFields.push('name');
    }
    if (!tokenSymbol.trim()) {
      missingFields.push('symbol');
    }
    if (!description.trim()) {
      missingFields.push('description');
    }
    if (!effectiveImageUri) {
      missingFields.push('image');
    }

    if (missingFields.length > 0) {
      const fields = missingFields.join(', ');
      showToast(`Please provide a token ${fields}.`, true);
      return;
    }

    if (!solanaWallet?.wallets?.[0]) {
      showToast('Please connect your wallet first.', true);
      return;
    }

    // Remove solAmountNum and related validation from handleLaunch
    // const solAmountNum = parseFloat(solAmount);
    // if (isNaN(solAmountNum) || solAmountNum < 0) {
    //   Alert.alert('Error', 'Please enter a valid SOL amount.');
    //   return;
    // }

    setIsLaunching(true);
    setStatus('Preparing launch...');

    try {
      analytics.trackButtonPress('launch_token', 'SendshotLaunchSection', {
        token_name: tokenName,
        token_symbol: tokenSymbol,
        platform: 'meteora',
        // sol_amount: solAmountNum, // Remove this line
      });

      console.log('[SendshotLaunchSection] Uploading image to sendshot.ag...');

      setLoading(true);
      setError(null);
      setProgress(0);
      console.log('Server URL:', SERVER_URL);
      // Get presigned URL from sendshot.ag
      const presignedUrlResponse = await fetch(`${SERVER_URL}/api/sendshot/get-presigned-pinata-url`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!presignedUrlResponse.ok) {
        throw new Error('Failed to get presigned URL');
      }

      const presignedUrlData = await presignedUrlResponse.json();
      console.log('[SendshotLaunchSection] Presigned URL data:', presignedUrlData);

      if (!presignedUrlData.success || !presignedUrlData.data?.url) {
        throw new Error('Invalid presigned URL response');
      }

      // Upload image to sendshot.ag using presigned URL
      const formData = new FormData();
      formData.append('file', {
        uri: imageUri!,
        type: 'image/jpeg',
        name: 'token-image.jpg',
      } as any);

      setProgress(50); // Halfway through process

      const uploadResult = await fetch(presignedUrlData.data.url, {
        method: 'POST',
        body: formData,
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (!uploadResult.ok) {
        throw new Error(`Upload failed: ${uploadResult.status}`);
      }

      const uploadData = await uploadResult.json();
      console.log('[SendshotLaunchSection] Upload result:', uploadData);

      // Extract IPFS hash from response 
      // The CID is nested under data.cid in the sendshot.ag response
      const ipfsHash = uploadData.data?.cid || uploadData.IpfsHash || uploadData.ipfsHash || uploadData.cid;

      if (!ipfsHash) {
        throw new Error('No IPFS hash received from upload');
      }

      setProgress(100);
      setUploadResponse(ipfsHash);
      setLoading(false);

      setLaunchPayload({
        tokenName: tokenName.trim(),
        tokenSymbol: tokenSymbol.trim().toUpperCase(),
        description: description.trim(),
        twitter: twitter.trim(),
        telegram: telegram.trim(),
        website: website.trim(),
        // solAmount: solAmountNum, // Remove this line
      });
    } catch (error: any) {
      console.error('[SendshotLaunchSection] Launch preparation error:', error);
      setLoading(false);
      setError(error.message || 'Failed to prepare for launch');
      showToast(error.message || 'Failed to prepare for launch', true);
      setIsLaunching(false);
    }
  };



  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      {/* Optional header (hidden in drawer design) */}
      {!hideHeader && (
        <View style={{ paddingTop: 36, paddingBottom: 32 }}>
          <Text
            style={{
              fontSize: TYPOGRAPHY.size.xxl || TYPOGRAPHY.size.heading || 32,
              fontWeight: 'bold',
              color: COLORS.white,
              textAlign: 'center',
              marginTop: 0,
              marginBottom: 0,
              letterSpacing: 0.5,
              textTransform: 'uppercase',
            }}
            accessibilityRole="header"
          >
            Launch token via Sendshot
          </Text>
          <View style={{ height: 4, width: 64, backgroundColor: COLORS.brandPrimary, alignSelf: 'center', borderRadius: 2, marginTop: 10 }} />
        </View>
      )}
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: contentHorizontalPadding, paddingBottom: 64 }}
      >
        {/* Top section: Image, Symbol, Name */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 40 }}>
          <TouchableOpacity
            onPress={handleImagePicker}
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: COLORS.lightBackground,
              justifyContent: 'center',
              alignItems: 'center',
              marginRight: 28,
              position: 'relative',
            }}
          >
            <View style={{ width: 72, height: 72, borderRadius: 36, overflow: 'hidden' }}>
              <BlurView intensity={16} style={StyleSheet.absoluteFill} />
              <LinearGradient
                colors={['rgba(255,255,255,0.10)', 'rgba(0,0,0,0.10)', 'transparent']}
                style={StyleSheet.absoluteFill}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              />
              {imageUri ? (
                <Image source={{ uri: imageUri }} style={{ width: 72, height: 72 }} />
              ) : (
                <Icons.SendshotDogPlaceholder width={72} height={72} />
              )}
            </View>
            <View style={{ position: 'absolute', bottom: -2, right: -2 }}>
              <Icons.SendshotEditBadge width={32} height={32} />
            </View>
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <TextInput
              style={{ color: COLORS.white, fontWeight: 'bold', fontSize: 16, marginBottom: 14, paddingHorizontal: 0, paddingVertical: 0 }}
              placeholder="Symbol"
              placeholderTextColor={COLORS.textHint}
              value={tokenSymbol}
              onChangeText={setTokenSymbol}
              maxLength={6}
              autoCapitalize="characters"
            />
            <TextInput
              style={{ color: COLORS.white, fontWeight: 'bold', fontSize: 20, marginBottom: 14, paddingHorizontal: 0, paddingVertical: 0 }}
              placeholder="Name"
              placeholderTextColor={COLORS.textHint}
              value={tokenName}
              onChangeText={setTokenName}
            />
            {/* Description moved below social row for pixel-accurate layout */}
          </View>
        </View>
        {/* Social row */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16, gap: 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 12 }}>
            <Icons.WebsiteIcon width={18} height={18} color={COLORS.white} />
            <TextInput
              style={{ color: COLORS.textHint, marginLeft: 8, flex: 1 }}
              placeholder="Website"
              placeholderTextColor={COLORS.textHint}
              value={website}
              onChangeText={setWebsite}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginLeft: 12 }}>
            <Icons.TwitterIcon width={18} height={18} color={COLORS.white} />
            <TextInput
              style={{ color: COLORS.textHint, marginLeft: 8, flex: 1 }}
              placeholder="Twitter"
              placeholderTextColor={COLORS.textHint}
              value={twitter}
              onChangeText={setTwitter}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
        </View>
        {/* Description box */}
        <View
          style={{
            borderRadius: 16,
            backgroundColor: 'rgba(255,255,255,0.06)',
            minHeight: 140,
            paddingHorizontal: 16,
            paddingVertical: 12,
            marginBottom: 24,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.06)'
          }}
        >
          <TextInput
            style={{ color: COLORS.textHint, fontSize: 16 }}
            placeholder="Add a description..."
            placeholderTextColor={COLORS.textHint}
            value={description}
            onChangeText={setDescription}
            multiline
          />
        </View>
        {/* Optional dashed media upload box (hidden in drawer design) */}
        {!hideDashedMedia && (
          <TouchableOpacity style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: COLORS.textHint, borderRadius: 16, padding: 32, alignItems: 'center', marginBottom: 44, backgroundColor: COLORS.lightBackground }} onPress={handleImagePicker}>
            <Icons.GalleryIcon width={32} height={32} color={COLORS.white} />
            <Text style={{ color: COLORS.white, fontWeight: '500', fontSize: 16, marginTop: 8 }}>Add photos & videos</Text>
            <Text style={{ color: COLORS.textHint, fontSize: 13, marginTop: 2 }}>Up to 4 items • 1 video limit (30 seconds)</Text>
          </TouchableOpacity>
        )}
        {/* Buy amount and Creator fee rows */}
        {/* Remove Buy amount row from render */}
        {/* <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 28 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <Icons.CoinStack style={{ width: 20, height: 20 }} color={COLORS.white} />
            <Text style={{ color: COLORS.white, marginLeft: 8 }}>Buy amount</Text>
          </View>
          <TextInput
            style={{ color: COLORS.white, fontWeight: '500', fontSize: 16, minWidth: 70, textAlign: 'right', backgroundColor: 'rgba(12,16,26,0.7)', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}
            placeholder="1"
            placeholderTextColor={COLORS.textHint}
            value={solAmount}
            onChangeText={setSolAmount}
            keyboardType="numeric"
            maxLength={10}
          />
        </View> */}
        {showFlywheelRow && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <Icons.FlywheelTechIcon width={15} height={20} />
              <Text style={{ color: COLORS.white, marginLeft: 8 }}>Flywheel Tech</Text>
              <TouchableOpacity 
                activeOpacity={0.7}
                onPress={() => setShowFlywheelInfoModal(true)}
                style={{ marginLeft: 8, padding: 4 }}
              >
                <Icons.infoIcon width={16} height={16} color={COLORS.textHint} />
              </TouchableOpacity>
            </View>
            <Switch
              value={useFlywheel}
              onValueChange={setUseFlywheel}
              trackColor={{ false: 'rgba(255,255,255,0.12)', true: COLORS.brandPrimary }}
              thumbColor={COLORS.white}
              ios_backgroundColor={'rgba(255,255,255,0.12)'}
            />
          </View>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 48 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <Icons.CreatorFeeIcon width={20} height={20} />
            <Text style={{ color: COLORS.white, marginLeft: 8 }}>Creator fee</Text>
          </View>
          <Text style={{ color: COLORS.brandPrimary, fontWeight: '600', fontSize: 16 }}>0.32%</Text>
        </View>
        {/* Swipe to confirm */}
        {useSwipeToConfirmSlider ? (
          <SwipeToConfirmSlider
            onSwipeComplete={handleLaunch}
            disabled={isLaunching}
            loading={isLaunching}
            text="Swipe to Launch"
            completedText="Launching..."
            style={{ marginTop: 0 }}
            showLaunchText={true}
            launchBottomText={status || "Launching token..."}
            resultMsg={status || undefined}
          />
        ) : (
          <SwipeableButton
            onSwipeComplete={handleLaunch}
            disabled={isLaunching}
            loading={isLaunching}
            text="Swipe to Create"
            completedText="Creating..."
            style={{ marginTop: 25, marginBottom: 8, backgroundColor: COLORS.lightBackground }}
          >
            <Icons.arrowRIght width={28} height={28} color={COLORS.brandPrimary} />
          </SwipeableButton>
        )}
        {/* Status - only show for SwipeableButton, not for SwipeToConfirmSlider */}
        {!useSwipeToConfirmSlider && status && (
          <View style={{ marginTop: 24, alignItems: 'center' }}>
            <Text style={{ color: COLORS.textHint }}>{status}</Text>
          </View>
        )}
      </ScrollView>
      
      {/* Flywheel Info Modal */}
      <FlywheelInfoModal
        visible={showFlywheelInfoModal}
        onClose={() => setShowFlywheelInfoModal(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: 'transparent',
  },
  title: {
    fontSize: TYPOGRAPHY.size.xl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    textAlign: 'center',
    flex: 1,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.lighterBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButtonText: {
    fontSize: 18,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  content: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 20,
    backgroundColor: 'transparent',
  },
  tokenIconSection: {
    alignItems: 'center',
    marginBottom: 30,
  },
  tokenIconContainer: {
    position: 'relative',
  },
  tokenIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  tokenIconPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.lighterBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tokenIconText: {
    fontSize: TYPOGRAPHY.size.xl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },
  editIconButton: {
    position: 'absolute',
    bottom: -5,
    right: -5,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.lighterBackground,
  },
  editIcon: {
    fontSize: 14,
  },
  inputSection: {
    marginBottom: 20,
  },
  tokenSymbolInput: {
    fontSize: TYPOGRAPHY.size.xl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    backgroundColor: 'rgba(12,16,26,0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 12,
    marginBottom: 8,
    minHeight: 35,
    borderRadius: 16,
  },
  nameLabel: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.greyMid,
    marginBottom: 8,
  },
  nameInput: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.white,
    backgroundColor: 'rgba(12,16,26,0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 12,
    minHeight: 30,
    borderRadius: 16,
  },
  descriptionInput: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.white,
    backgroundColor: 'rgba(12,16,26,0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 12,
    minHeight: 50,
    textAlignVertical: 'top',
    borderRadius: 16,
  },
  socialLinksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 30,
  },
  socialLinkContainer: {
    flex: 1,
    marginHorizontal: 5,
  },
  socialIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.lighterBackground,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  socialIcon: {
    fontSize: 18,
  },
  socialLabel: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.greyMid,
    marginBottom: 8,
  },
  socialInput: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.white,
    backgroundColor: 'rgba(12,16,26,0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 12,
    minHeight: 25,
    borderRadius: 16,
  },
  mediaUploadContainer: {
    borderWidth: 2,
    borderColor: COLORS.borderDarkColor,
    borderStyle: 'dashed',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 30,
    backgroundColor: COLORS.lighterBackground,
  },
  mediaUploadContent: {
    alignItems: 'center',
  },
  mediaIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.lighterBackground,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  mediaIcon: {
    fontSize: 24,
  },
  mediaUploadTitle: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.white,
    marginBottom: 4,
  },
  mediaUploadSubtitle: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.greyMid,
    textAlign: 'center',
  },
  bottomSection: {
    marginTop: 20,
    marginBottom: 30,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
  },
  bottomIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.drawerBg,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  bottomIcon: {
    fontSize: 18,
  },
  bottomLabel: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.white,
    flex: 1,
  },
  bottomValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bottomValue: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.greyMid,
    marginRight: 8,
  },
  bottomArrow: {
    fontSize: TYPOGRAPHY.size.lg,
    color: COLORS.greyMid,
  },
  hiddenInput: {
    position: 'absolute',
    opacity: 0,
    height: 0,
    width: 0,
  },
  statusContainer: {
    marginBottom: 16,
    padding: 12,
    backgroundColor: COLORS.lightBackground,
    borderRadius: 10,
  },
  statusText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.greyLight,
    textAlign: 'center',
  },
  buttonContainer: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    backgroundColor: 'transparent',
  },
  launchButton: {
    backgroundColor: 'rgba(12,16,26,0.7)',
    borderRadius: 25,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    flexDirection: 'row',
  },
  launchButtonDisabled: {
    backgroundColor: COLORS.lightBackground,
    opacity: 0.8,
  },
  launchButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  launchButtonIcon: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    marginRight: 8,
  },
  launchButtonText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.white,
  },
  buyAmountInput: {
    minWidth: 70,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(12,16,26,0.7)',
    color: COLORS.white,
    borderRadius: 16,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    textAlign: 'right',
    marginRight: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  buyAmountSuffix: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
});

export default SendshotLaunchSection; 