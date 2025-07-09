import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import COLORS from '@/assets/colors';
import styles from './styles';

interface OrdersModalProps {
  visible: boolean;
  onClose: () => void;
  orders: any[];
  isLoadingOrders: boolean;
  hasUserAccount: boolean;
  orderFilter: 'open' | 'filled' | 'all';
  onFilterChange: (filter: 'open' | 'filled' | 'all') => void;
  onRefresh: () => void;
  selectedMarketSymbol: string;
}

const OrdersModal: React.FC<OrdersModalProps> = ({
  visible,
  onClose,
  orders,
  isLoadingOrders,
  hasUserAccount,
  orderFilter,
  onFilterChange,
  onRefresh,
  selectedMarketSymbol,
}) => {
  const formatOrderDirection = (direction: string) => {
    return direction === 'long' ? 'LONG' : 'SHORT';
  };

  const formatOrderType = (orderType: string) => {
    switch (orderType?.toLowerCase()) {
      case 'market': return 'Market';
      case 'limit': return 'Limit';
      case 'triggermarket': return 'Stop Market';
      case 'triggerlimit': return 'Stop Limit';
      default: return orderType || 'Unknown';
    }
  };

  const formatOrderStatus = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'open': return 'Open';
      case 'filled': return 'Filled';
      case 'cancelled': return 'Cancelled';
      case 'partial': return 'Partially Filled';
      default: return status || 'Unknown';
    }
  };

  const getOrderStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'open': return '#63D4FF';
      case 'filled': return '#34C759';
      case 'cancelled': return '#FF3B30';
      case 'partial': return '#FF9500';
      default: return COLORS.greyMid;
    }
  };

  const getDirectionColor = (direction: string) => {
    return direction === 'long' ? '#34C759' : '#FF3B30';
  };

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
            <Text style={styles.title}>Your Orders</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.closeButton}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Filter Tabs */}
          <View style={styles.filterTabs}>
            {(['open', 'filled', 'all'] as const).map((filter) => (
              <TouchableOpacity
                key={filter}
                style={[
                  styles.filterTab,
                  orderFilter === filter && styles.activeFilterTab
                ]}
                onPress={() => onFilterChange(filter)}
              >
                <Text style={[
                  styles.filterTabText,
                  orderFilter === filter && styles.activeFilterTabText
                ]}>
                  {filter.charAt(0).toUpperCase() + filter.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Orders List */}
          <View style={styles.ordersContainer}>
            {isLoadingOrders ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={COLORS.brandPrimary} />
                <Text style={styles.loadingText}>Loading orders...</Text>
              </View>
            ) : orders.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>
                  No {orderFilter} orders found
                </Text>
                <Text style={styles.emptySubtext}>
                  {hasUserAccount
                    ? `Your ${orderFilter} orders will appear here`
                    : 'Please create a Drift account first'}
                </Text>
                {hasUserAccount && (
                  <TouchableOpacity
                    style={styles.debugButton}
                    onPress={() => {
                      console.log('🔍 Debug info:');
                      console.log('- Has user account:', hasUserAccount);
                      console.log('- Order filter:', orderFilter);
                      console.log('- Orders array:', orders);
                    }}
                  >
                    <Text style={styles.debugButtonText}>Debug Info</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <FlatList
                data={orders}
                keyExtractor={(item, index) => `${item.orderId || item.userOrderId || index}`}
                renderItem={({ item }) => (
                  <View style={styles.orderItem}>
                    {/* Order Header */}
                    <View style={styles.orderHeader}>
                      <View style={styles.orderHeaderLeft}>
                        <View style={[
                          styles.directionBadge,
                          { backgroundColor: getDirectionColor(item.direction) }
                        ]}>
                          <Text style={styles.directionText}>
                            {formatOrderDirection(item.direction)}
                          </Text>
                        </View>
                        <Text style={styles.marketText}>
                          {item.market || selectedMarketSymbol || 'SOL'}-PERP
                        </Text>
                      </View>
                      <View style={styles.orderHeaderRight}>
                        <Text style={[
                          styles.statusText,
                          { color: getOrderStatusColor(item.status) }
                        ]}>
                          {formatOrderStatus(item.status)}
                        </Text>
                        <Text style={styles.timeText}>
                          {item.ts ? new Date(item.ts * 1000).toLocaleTimeString() : '--:--'}
                        </Text>
                      </View>
                    </View>

                    {/* Order Details */}
                    <View style={styles.orderDetails}>
                      <View style={styles.orderDetailRow}>
                        <Text style={styles.orderDetailLabel}>Type</Text>
                        <Text style={styles.orderDetailValue}>
                          {formatOrderType(item.orderType)}
                        </Text>
                      </View>

                      <View style={styles.orderDetailRow}>
                        <Text style={styles.orderDetailLabel}>Size</Text>
                        <Text style={styles.orderDetailValue}>
                          {item.baseAssetAmountFilled
                            ? `${parseFloat(item.baseAssetAmountFilled).toFixed(4)}`
                            : item.baseAssetAmount
                              ? `${parseFloat(item.baseAssetAmount).toFixed(4)}`
                              : '--'
                          }
                        </Text>
                      </View>

                      <View style={styles.orderDetailRow}>
                        <Text style={styles.orderDetailLabel}>Price</Text>
                        <Text style={styles.orderDetailValue}>
                          {item.price
                            ? `$${parseFloat(item.price).toFixed(4)}`
                            : item.oraclePrice
                              ? `$${parseFloat(item.oraclePrice).toFixed(4)} (Market)`
                              : 'Market'
                          }
                        </Text>
                      </View>

                      {item.filledBaseAssetAmount && parseFloat(item.filledBaseAssetAmount) > 0 && (
                        <View style={styles.orderDetailRow}>
                          <Text style={styles.orderDetailLabel}>Fill</Text>
                          <Text style={styles.orderDetailValue}>
                            {((parseFloat(item.filledBaseAssetAmount) / parseFloat(item.baseAssetAmount || '1')) * 100).toFixed(1)}%
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                )}
                showsVerticalScrollIndicator={false}
              />
            )}
          </View>

          {/* Refresh Button */}
          <TouchableOpacity
            style={styles.refreshButton}
            onPress={onRefresh}
            disabled={isLoadingOrders}
          >
            <Text style={styles.refreshButtonText}>
              {isLoadingOrders ? 'Refreshing...' : 'Refresh Orders'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

export default OrdersModal; 