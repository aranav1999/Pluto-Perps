import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import COLORS from '@/assets/colors';
import styles from './styles';

interface OrderDetails {
  feeTier: string;
  estimatedLiquidationPrice: string;
  currentPosition: string;
  newPosition: string;
  orderValue: string;
  auctionStartPrice: string;
  maxPrice: string;
}

interface OrderConfirmationModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isProcessingOrder: boolean;
  isLongOrder: boolean;
  selectedMarketSymbol: string;
  orderDetails: OrderDetails | null;
}

const OrderConfirmationModal: React.FC<OrderConfirmationModalProps> = ({
  visible,
  onClose,
  onConfirm,
  isProcessingOrder,
  isLongOrder,
  selectedMarketSymbol,
  orderDetails,
}) => {
  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleContainer}>
              <View style={[
                styles.directionBadge,
                { backgroundColor: isLongOrder ? COLORS.brandPrimary : '#FF3B30' }
              ]}>
                <Text style={styles.directionBadgeText}>
                  {isLongOrder ? 'B' : 'S'}
                </Text>
              </View>
              <Text style={styles.title}>
                {isLongOrder ? 'Long' : 'Short'} {selectedMarketSymbol || 'SOL'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.closeButton}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Order Details */}
          {orderDetails && (
            <View style={styles.detailsContainer}>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Fee Tier</Text>
                <Text style={styles.detailValue}>{orderDetails.feeTier}</Text>
              </View>

              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Est. Liquidation Price</Text>
                <Text style={styles.detailValue}>
                  {orderDetails.estimatedLiquidationPrice}
                </Text>
              </View>

              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Position</Text>
                <Text style={styles.detailValue}>
                  {orderDetails.currentPosition} → {orderDetails.newPosition}
                </Text>
              </View>

              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Order Value</Text>
                <Text style={styles.detailValue}>{orderDetails.orderValue}</Text>
              </View>

              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Auction Start Price</Text>
                <Text style={styles.detailValue}>{orderDetails.auctionStartPrice}</Text>
              </View>

              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Max Price</Text>
                <Text style={styles.detailValue}>{orderDetails.maxPrice}</Text>
              </View>
            </View>
          )}

          {/* Chart Placeholder */}
          <View style={styles.chartContainer}>
            <Text style={styles.chartPlaceholder}>
              Chart visualization would go here
            </Text>
          </View>

          {/* Continue Button */}
          <View style={styles.actionContainer}>
            <TouchableOpacity
              style={[
                styles.continueButton,
                { backgroundColor: isLongOrder ? '#34C759' : '#FF3B30' },
                isProcessingOrder && { opacity: 0.7 }
              ]}
              onPress={onConfirm}
              disabled={isProcessingOrder}
            >
              {isProcessingOrder ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.continueButtonText}>
                  Continue
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default OrderConfirmationModal; 