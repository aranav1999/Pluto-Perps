import React, { useState } from 'react';
import { View, Text, Button, ActivityIndicator, Alert } from 'react-native';
import { useSendshot } from '../hooks/useSendshot';
import { useWallet } from '@/modules/wallet-providers';

const TEST_TOKEN = {
  tokenName: 'TestToken',
  tokenSymbol: 'TST',
  description: 'A test token launched via Privy',
  twitter: '',
  telegram: '',
  website: '',
  imageUri: 'https://placehold.co/100x100',
  solAmount: 0.1,
  platform: 'meteora' as 'meteora',
};

export const SendshotQuickLaunchExample: React.FC = () => {
  const { launchToken } = useSendshot();
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const handleLaunch = async () => {
    setLoading(true);
    setStatus('Starting launch...');
    setResult(null);
    try {
      const res = await launchToken({
        ...TEST_TOKEN,
        onStatusUpdate: setStatus,
      });
      setResult(res);
      if (res?.success) {
        Alert.alert('Success', `Mint: ${res.mintAddress}\nTx: ${res.transactionId}`);
      } else {
        Alert.alert('Error', res?.error || 'Unknown error');
      }
    } catch (e: any) {
      setResult({ error: e.message || 'Unknown error' });
      Alert.alert('Error', e.message || 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ padding: 24 }}>
      <Text style={{ fontWeight: 'bold', fontSize: 18, marginBottom: 12 }}>
        Quick Sendshot Launch Example
      </Text>
      <Button title="Launch Test Token" onPress={handleLaunch} disabled={loading} />
      {loading && <ActivityIndicator style={{ marginTop: 16 }} />}
      {status && <Text style={{ marginTop: 16 }}>Status: {status}</Text>}
      {result && (
        <View style={{ marginTop: 16 }}>
          <Text>Result:</Text>
          <Text selectable style={{ fontSize: 12 }}>{JSON.stringify(result, null, 2)}</Text>
        </View>
      )}
    </View>
  );
};

export default SendshotQuickLaunchExample; 