import React from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity } from 'react-native';
import COLORS from '@/assets/colors';

interface PositionClosingIndicatorProps {
  status: 'closing' | 'processing' | 'finalizing' | 'updating';
  onRefresh?: () => void;
  onDismiss?: () => void;
}

const PositionClosingIndicator: React.FC<PositionClosingIndicatorProps> = ({ status, onRefresh, onDismiss }) => {
    const getStatusText = () => {
        switch (status) {
            case 'closing':
                return 'Your position is being closed...';
            case 'processing':
                return 'Processing your position closure...';
            case 'finalizing':
                return 'Finalizing position closure...';
                        case 'updating':
        return 'Position closed - Tap to refresh';
      default:
        return 'Processing...';
    }
  };

    const getStatusColor = () => {
        return COLORS.brandPrimary; // Use brand color for all closing states
    };

      const isUpdating = status === 'updating';
  
  const Component = isUpdating ? TouchableOpacity : View;
  
  return (
    <Component 
      style={{
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderRadius: 8,
        padding: 12,
        marginTop: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: isUpdating ? 'space-between' : 'center',
        gap: 8,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
      }}
      onPress={isUpdating ? onRefresh : undefined}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ActivityIndicator size="small" color={getStatusColor()} />
        <Text style={{
          color: getStatusColor(),
          fontSize: 14,
          fontWeight: '500',
        }}>
          {getStatusText()}
        </Text>
      </View>
      
      {isUpdating && (
        <TouchableOpacity 
          onPress={onDismiss}
          style={{
            paddingHorizontal: 8,
            paddingVertical: 4,
          }}
        >
          <Text style={{
            color: 'rgba(255, 255, 255, 0.6)',
            fontSize: 12,
            fontWeight: '500',
          }}>
            Dismiss
          </Text>
        </TouchableOpacity>
      )}
    </Component>
  );
};

export default PositionClosingIndicator; 