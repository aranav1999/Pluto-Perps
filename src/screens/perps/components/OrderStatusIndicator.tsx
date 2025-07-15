import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import COLORS from '@/assets/colors';

interface OrderStatusIndicatorProps {
    status: 'placing' | 'filling' | 'processing' | 'finalizing';
}

const OrderStatusIndicator: React.FC<OrderStatusIndicatorProps> = ({ status }) => {
    const getStatusText = () => {
        switch (status) {
            case 'placing':
                return 'Order is being placed...';
            case 'filling':
                return 'Order is being filled...';
            case 'processing':
                return 'Processing your order...';
            case 'finalizing':
                return 'Finalizing your position...';
            default:
                return 'Processing...';
        }
    };

    const getStatusColor = () => {
        switch (status) {
            case 'placing':
                return '#FFA500'; // Orange
            case 'filling':
                return '#1E90FF'; // Blue
            case 'processing':
                return '#32CD32'; // Lime green
            case 'finalizing':
                return '#00CED1'; // Dark turquoise
            default:
                return '#FFA500';
        }
    };

    return (
        <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            paddingVertical: 8,
            paddingHorizontal: 12,
            backgroundColor: 'rgba(255, 255, 255, 0.1)',
            borderRadius: 8,
            marginTop: 8,
        }}>
            <ActivityIndicator
                size="small"
                color={getStatusColor()}
                style={{ marginRight: 8 }}
            />
            <Text style={{
                color: getStatusColor(),
                fontSize: 13,
                fontWeight: '500',
                textAlign: 'center',
            }}>
                {getStatusText()}
            </Text>
        </View>
    );
};

export default OrderStatusIndicator; 