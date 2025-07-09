import React, { useState, useEffect } from 'react';
import { View, Text, Modal, TouchableOpacity } from 'react-native';
import { DriftMarket } from '@/shared/types/drift';
import styles from './styles';

interface PriceInfoModalProps {
  visible: boolean;
  onClose: () => void;
  selectedMarket: DriftMarket | null;
}

const formatUsd = (value: number | string) => {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return '$0';

  if (num >= 1_000_000_000) {
    return `$${(num / 1_000_000_000).toFixed(2)}B`;
  }
  if (num >= 1_000_000) {
    return `$${(num / 1_000_000).toFixed(2)}M`;
  }
  if (num >= 1_000) {
    return `$${(num / 1_000).toFixed(2)}K`;
  }
  return `$${num.toFixed(2)}`;
};

const formatPrice = (value: number | string) => {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return '$0.00';
  return `$${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`;
};

const InfoRow = ({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={[styles.infoValue, valueColor ? { color: valueColor } : {}]}>
      {value}
    </Text>
  </View>
);

const PriceInfoModal: React.FC<PriceInfoModalProps> = ({
  visible,
  onClose,
  selectedMarket,
}) => {
  const [countdown, setCountdown] = useState('');

  useEffect(() => {
    if (!selectedMarket || !visible) return;

    const interval = setInterval(() => {
      if (!selectedMarket?.next_funding_rate_timestamp) {
        setCountdown('00:00:00');
        return;
      }
      const now = new Date().getTime();
      const nextFundingTime = parseInt(
        selectedMarket.next_funding_rate_timestamp,
        10,
      );
      const diff = nextFundingTime - now;

      if (diff <= 0) {
        setCountdown('00:00:00');
        clearInterval(interval);
        return;
      }

      const hours = Math.floor(
        (diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60),
      );
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setCountdown(
        `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
          2,
          '0',
        )}:${String(seconds).padStart(2, '0')}`,
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [selectedMarket, visible]);

  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPressOut={onClose}
      >
        {selectedMarket && (
          <View style={styles.modalContent}>
            <InfoRow
              label="Mark / Oracle"
              value={`${formatPrice(
                selectedMarket.last_price,
              )} / ${formatPrice(selectedMarket.index_price)}`}
            />
            <InfoRow
              label="Open Interest"
              value={formatUsd(
                parseFloat(selectedMarket.open_interest) *
                parseFloat(selectedMarket.last_price),
              )}
            />
            <InfoRow
              label="24h Volume"
              value={formatUsd(selectedMarket.quote_volume)}
            />
            <InfoRow
              label="Funding / Countdown"
              value={`${(
                parseFloat(selectedMarket.funding_rate) * 100
              ).toFixed(4)}% ${countdown}`}
              valueColor={
                parseFloat(selectedMarket.funding_rate) >= 0
                  ? '#34C759'
                  : '#FF3B30'
              }
            />
          </View>
        )}
      </TouchableOpacity>
    </Modal>
  );
};

export default PriceInfoModal; 