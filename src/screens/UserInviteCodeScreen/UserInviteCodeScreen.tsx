import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { FinalAuthApiService } from '@/shared/services/finalAuthApiService';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { styles } from './UserInviteCodeScreen.styles';

interface InviteCode {
  code: string;
  is_used: boolean;
  used_by: string | null;
  used_at: string | null;
  created_at: string;
}

interface UserCodesData {
  codes: InviteCode[];
  totalCodes: number;
  usedCodes: number;
  availableCodes: number;
}

const UserInviteCodeScreen: React.FC = () => {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(false);
  const [codes, setCodes] = useState<InviteCode[]>([]);
  const [error, setError] = useState<string | null>(null);

  const fetchUserCodes = useCallback(async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await FinalAuthApiService.get<{
        success: boolean;
        data: UserCodesData;
        error?: string;
      }>('/api/invite/get-user-codes');

      if (response.data.success) {
        setCodes(response.data.data.codes);
      } else {
        setError(response.data.error || 'Failed to fetch invite codes');
      }
    } catch (err: any) {
      console.error('Error fetching invite codes:', err);
      if (err.response?.data?.error) {
        setError(err.response.data.error);
      } else {
        setError('Network error. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }, []);


  // Try to get codes from prefetch service first, fallback to API call
  React.useEffect(() => {
    const prefetchedData = dataPrefetchService.getPrefetchedData();
    
    if (prefetchedData.userInviteCodes && prefetchedData.userInviteCodes.length > 0) {
      console.log('🎁 Using prefetched invite codes');
      setCodes(prefetchedData.userInviteCodes);
    } else {
      console.log('🎁 Prefetched codes not available, fetching from API');
      fetchUserCodes();
    }
  }, [fetchUserCodes]);

  const handleShareCode = useCallback(async (codeToShare: string) => {
    const shareMessage = `The most degen way to trade on Solana is finally here — gated, private, and only for those with an invite.

💸 With PlutoPerps, you can:
Trade with insane leverage and Multiply your gains (or losses 👀)

🎟️ Your invite code:

**${codeToShare}**

🔗 Download via TestFlight:

https://testflight.apple.com/join/WgWYHQB9

Only works once — be quick before someone else apes in.🙈`;
    
    try {
      await Share.share({
        message: shareMessage,
        title: 'PlutoPerps Invite',
      });
    } catch (error) {
      console.error('Error sharing code:', error);
    }
  }, []);

  const handleGoBack = () => {
    navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
          <Icons.ArrowLeft width={22} height={22} color={COLORS.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Invite a Friend</Text>
        <View style={{ width: 22 }} />
      </View>

      {/* Content */}
      <View style={styles.content}>
        {/* Loading State */}
        {loading && (
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <ActivityIndicator size="small" color={COLORS.white} />
              <Text style={styles.rowText}>Loading your invite codes...</Text>
            </View>
          </View>
        )}

        {/* Error Display */}
        {error && (
          <View style={styles.errorRow}>
            <View style={styles.rowLeft}>
              <Icons.CloseIcon width={18} height={18} color={COLORS.errorRed} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={fetchUserCodes}
              activeOpacity={0.7}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Instructions - Moved to top */}
        {!loading && !error && (
          <View style={styles.instructionsRow}>
            <View style={styles.instructionsHeader}>
              <Icons.GiftIcon width={24} height={24} color={COLORS.white} />
              <Text style={styles.instructionsTitle}>How it Works</Text>
            </View>
            <Text style={styles.instructionsDescription}>Share a code with a friend, they enter it at signup, and each code can be used only once.</Text>
          </View>
        )}

        {/* Display All 5 Codes */}
        {!loading && !error && codes.map((code) => (
          <View key={code.code} style={[styles.row, code.is_used && styles.disabledRow]}>
            <View style={styles.codeSection}>
              <View style={styles.headerRow}>
                <Text style={[styles.rowText, code.is_used && styles.disabledText]}>
                  Invite Code
                </Text>
                {!code.is_used ? (
                  <TouchableOpacity
                    style={styles.shareButton}
                    onPress={() => handleShareCode(code.code)}
                    activeOpacity={0.7}
                  >
                    <Icons.ShareBox width={18} height={18} color={COLORS.white} />
                    <Text style={styles.shareText}>Share</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.usedButton}>
                    <Icons.CheckedBox width={18} height={18} color={COLORS.textHint} />
                    <Text style={styles.usedButtonText}>Used</Text>
                  </View>
                )}
              </View>
              <View style={styles.codeContainer}>
                {code.code.split('').map((char, charIndex) => (
                  <View
                    key={charIndex}
                    style={[
                      styles.codeBox,
                      code.is_used && styles.disabledCodeBox
                    ]}
                  >
                    <Text style={[styles.codeChar, code.is_used && styles.disabledCodeChar]}>
                      {char}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
};

export default UserInviteCodeScreen;