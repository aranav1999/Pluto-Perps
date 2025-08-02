import React from 'react';
import { View, Text, Image } from 'react-native';
import { styles } from '../styles';

interface EmptyStateProps {
  activeTab: 'Wallet' | 'Perps';
}

const EmptyState: React.FC<EmptyStateProps> = ({ activeTab }) => {
  const getEmptyStateContent = () => {
    if (activeTab === 'Wallet') {
      return {
        title: 'No transactions yet',
        description: 'Make your first transaction on\nSolana to see it here'
      };
    } else {
      return {
        title: 'No trades yet',
        description: 'Make your first trade on\nperps to see it here'
      };
    }
  };

  const { title, description } = getEmptyStateContent();

  return (
    <View style={styles.emptyStateContainer}>
      <Image
        source={require('@/assets/images/mean_pluto.png')}
        style={styles.emptyStateImage}
        resizeMode="contain"
      />
      <Text style={styles.emptyStateTitle}>{title}</Text>
      <Text style={styles.emptyStateDescription}>{description}</Text>
    </View>
  );
};

export default EmptyState;