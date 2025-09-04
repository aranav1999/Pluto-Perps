import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';

const styles = StyleSheet.create({
  chartSection: {
    flex: 1,
    marginTop: 20,
    marginBottom: 10,
  },
  chartContainer: {
    height: 520,
    backgroundColor: COLORS.background,
    overflow: 'hidden',
  },
});

export default styles; 