import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Clipboard,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { FinalAuthApiService } from '@/shared/services/finalAuthApiService';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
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
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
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

  const handleCopyCode = useCallback(async (code: string) => {
    try {
      await Clipboard.setString(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch (err) {
      console.error('Error copying to clipboard:', err);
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

        {/* Display All 5 Codes */}
        {!loading && !error && codes.map((code, index) => (
          <View key={code.code} style={[styles.row, code.is_used && styles.disabledRow]}>
            <View style={styles.rowLeft}>
              <Icons.GiftIcon 
                width={18} 
                height={18} 
                color={code.is_used ? COLORS.textHint : COLORS.brandPrimary} 
              />
              <View>
                <Text style={[styles.rowText, code.is_used && styles.disabledText]}>
                  Invite Code {index + 1}
                </Text>
                <Text style={[styles.codeText, code.is_used && styles.disabledCodeText]}>
                  {code.code}
                </Text>
                {code.is_used && (
                  <Text style={styles.usedText}>Used</Text>
                )}
                {copiedCode === code.code && (
                  <Text style={styles.copiedText}>Copied to clipboard!</Text>
                )}
              </View>
            </View>
            {!code.is_used && (
              <TouchableOpacity
                style={styles.copyButton}
                onPress={() => handleCopyCode(code.code)}
                activeOpacity={0.7}
              >
                {copiedCode === code.code ? (
                  <Icons.CheckIcon width={20} height={20} color={COLORS.successGreen} />
                ) : (
                  <Icons.copyIcon width={20} height={20} color={COLORS.brandPrimary} />
                )}
              </TouchableOpacity>
            )}
          </View>
        ))}

        {/* Instructions */}
        {!loading && !error && (
          <View style={styles.instructionsRow}>
            <View style={styles.rowLeft}>
              <Icons.infoIcon width={18} height={18} color={COLORS.white} />
              <View>
                <Text style={styles.rowText}>How it works</Text>
                <Text style={styles.instructionText}>Share your codes with friends</Text>
                <Text style={styles.instructionText}>They enter it when signing up</Text>
                <Text style={styles.instructionText}>Used codes cannot be shared again</Text>
              </View>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
};

export default UserInviteCodeScreen;