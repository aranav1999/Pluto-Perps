import React from 'react';
import { useSelector } from 'react-redux';
import { View } from 'react-native';
import TradingViewChart from '@/screens/perps/components/TradingViewChart';

const PreloadChart = () => {
  const isLoggedIn = useSelector((state: any) => state.auth.isLoggedIn);

  if (!isLoggedIn) return null;

  return (
    <View style={{ position: 'absolute', top: -9999, left: -9999, width: 1, height: 1, opacity: 0 }}>
      <TradingViewChart
        symbol="SOL-PERP"
        marketType="perp"
        theme="dark"
        height={1}
        timeframe="1m"
        onPriceChange={() => {}}
        onVolumeChange={() => {}}
        onReady={() => console.log('TradingView chart preloaded')}
      />
    </View>
  );
};

export default PreloadChart; 