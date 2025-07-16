import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Dimensions,
    Modal,
    ActivityIndicator,
    Alert,
} from 'react-native';
import COLORS from '@/assets/colors';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import Icons from '@/assets/svgs';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { PositionDirection } from '@drift-labs/sdk';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';

type RootStackParamList = {
    LeverageScreen: {
        isLong: boolean;
        selectedMarket: string;
        amount: string;
    };
};

type LeverageScreenRouteProp = RouteProp<RootStackParamList, 'LeverageScreen'>;

const { height: screenHeight } = Dimensions.get('window');

const LeverageScreen = () => {
    const navigation = useNavigation();
    const route = useRoute<LeverageScreenRouteProp>();
    const { driftService } = useDrift();

    const { isLong, selectedMarket, amount } = route.params;

    const [leverage, setLeverage] = useState(50);
    const [isOrderConfirmationVisible, setOrderConfirmationVisible] = useState(false);
    const [isProcessingOrder, setIsProcessingOrder] = useState(false);
    const sliderHeight = screenHeight * 0.55;

    const handleContinue = () => {
        setOrderConfirmationVisible(true);
    };

    const handleCloseOrderConfirmation = () => {
        setOrderConfirmationVisible(false);
    };

    const handlePlaceOrder = async () => {
        // Use the same readiness check as the reducer - check unifiedDriftManager directly
        const driftService = unifiedDriftManager.isReady() 
            ? await unifiedDriftManager.waitForDriftService() 
            : null;

        if (!driftService) {
            Alert.alert('Error', 'Service not ready');
            return;
        }

        setIsProcessingOrder(true);

        try {
            // Calculate the notional value for perpetual futures
            const orderAmount = parseFloat(amount) || 15;

            // For perpetual futures: orderAmount is the margin/collateral
            // Total notional value = margin × leverage
            const notionalValue = orderAmount * leverage;

            // Get market index - assuming SOL-PERP has index 0 for now
            // In a real app, you'd map selectedMarket to the correct market index
            const marketIndex = 0;

            console.log(`Placing ${isLong ? 'long' : 'short'} order:`, {
                orderAmount: `$${orderAmount}`,
                leverage: `${leverage}x`,
                notionalValueUsd: `$${notionalValue}`,
            });

            // Place the order using Swift API with notional value in USD
            const result = await driftService.placeSwiftMarketOrder(
                marketIndex,
                isLong ? PositionDirection.LONG : PositionDirection.SHORT,
                notionalValue, // Pass notional value in USD
                undefined, // stopLossPrice
                undefined, // takeProfitPrice
                false, // isClosePosition - this is an opening order
                undefined // baseAssetAmount - not needed for opening orders
            );

            console.log('Order placed:', result);
            Alert.alert('Success', `${isLong ? 'Long' : 'Short'} order placed successfully!`, [
                {
                    text: 'OK',
                    onPress: () => {
                        // Close modal and navigate back to PerpsScreen
                        setOrderConfirmationVisible(false);
                        (navigation as any).navigate('MainTabs', {
                            screen: 'Perps',
                        });
                    }
                }
            ]);

        } catch (error) {
            console.error('Error placing order:', error);
            Alert.alert(
                'Order Failed',
                error instanceof Error ? error.message : 'An error occurred while placing the order'
            );
        } finally {
            setIsProcessingOrder(false);
        }
    };

    const handleSliderTouch = (event: any) => {
        const { locationY } = event.nativeEvent;
        const percentage = Math.max(0, Math.min(1, locationY / sliderHeight));
        const newLeverage = Math.round((1 - percentage) * 100);
        setLeverage(newLeverage);
    };

    const renderScaleLines = () => {
        const lines = [];
        for (let i = 0; i <= 100; i += 5) {
            const isMainLine = i % 25 === 0;
            const position = ((100 - i) / 100) * sliderHeight;
            lines.push(
                <View
                    key={i}
                    style={[
                        styles.scaleLine,
                        {
                            top: position,
                            height: isMainLine ? 2 : 1,
                            backgroundColor: isMainLine
                                ? 'rgba(0, 255, 255, 0.4)'
                                : 'rgba(0, 255, 255, 0.15)',
                        },
                    ]}
                />,
            );
        }
        return lines;
    };

    const renderLeverageLabels = () => {
        const labels = [100, 75, 50, 25, 0];
        return labels.map((value) => (
            <Text
                key={value}
                style={[
                    styles.leverageLabel,
                    {
                        top: ((100 - value) / 100) * sliderHeight - 10,
                    },
                ]}
            >
                {value}x
            </Text>
        ));
    };

    // Calculate order details
    const orderAmount = parseFloat(amount) || 15;
    const currentPrice = 200; // Mock price for SOL

    // Correct calculation: notional value = margin × leverage, base asset = notional / price
    const notionalValue = orderAmount * leverage;
    const baseAssetAmount = notionalValue / currentPrice;

    const estimatedLiquidationPrice = isLong
        ? (currentPrice * (1 - 1 / leverage)).toFixed(2)
        : (currentPrice * (1 + 1 / leverage)).toFixed(2);

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                >
                    <Icons.ArrowLeft width={24} height={24} color={COLORS.white} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>
                    {isLong ? 'LONG' : 'SHORT'} {selectedMarket || 'SOL-PERP'}
                </Text>
                <View style={{ width: 40 }} />
            </View>

            <View style={styles.content}>
                <View style={styles.leverageDisplay}>
                    <Text style={styles.leverageValue}>{leverage}x</Text>
                    <Text style={styles.leverageSubtext}>Set Leverage</Text>
                </View>

                <View style={[styles.sliderContainer, { height: sliderHeight }]}>
                    <View style={styles.labelsContainer}>{renderLeverageLabels()}</View>

                    <View
                        style={styles.sliderArea}
                        onStartShouldSetResponder={() => true}
                        onMoveShouldSetResponder={() => true}
                        onResponderGrant={handleSliderTouch}
                        onResponderMove={handleSliderTouch}
                    >
                        {renderScaleLines()}

                        {/* Custom thumb positioned based on slider value */}
                        <View
                            style={[
                                styles.sliderThumb,
                                {
                                    top: ((100 - leverage) / 100) * sliderHeight - 25,
                                },
                            ]}
                            pointerEvents="none"
                        >
                            <LinearGradient
                                colors={
                                    isLong
                                        ? ['#63D4FF', '#1AB4E3']
                                        : ['#FF6B6B', '#FF3B30']
                                }
                                style={styles.thumbGradient}
                            >
                                <Text style={styles.thumbText}>{leverage}x Leverage</Text>
                            </LinearGradient>
                        </View>
                    </View>
                </View>
            </View>

            <View style={styles.bottomSection}>
                <TouchableOpacity onPress={handleContinue}>
                    <LinearGradient
                        colors={
                            isLong
                                ? ['#63D4FF', '#1AB4E3']
                                : ['#FF6B6B', '#FF3B30']
                        }
                        style={styles.continueButton}
                    >
                        <Text style={styles.continueButtonText}>Continue</Text>
                    </LinearGradient>
                </TouchableOpacity>
            </View>

            {/* Order Confirmation Modal */}
            <Modal
                animationType="slide"
                transparent={true}
                visible={isOrderConfirmationVisible}
                onRequestClose={handleCloseOrderConfirmation}
            >
                <View style={orderModalStyles.overlay}>
                    <View style={orderModalStyles.container}>
                        {/* Header */}
                        <View style={orderModalStyles.header}>
                            <View style={orderModalStyles.titleContainer}>
                                <View style={[
                                    orderModalStyles.directionBadge,
                                    { backgroundColor: isLong ? '#34C759' : '#FF3B30' }
                                ]}>
                                    <Text style={orderModalStyles.directionBadgeText}>
                                        {isLong ? 'L' : 'S'}
                                    </Text>
                                </View>
                                <Text style={orderModalStyles.title}>
                                    {isLong ? 'Long' : 'Short'} {selectedMarket || 'SOL-PERP'}
                                </Text>
                            </View>
                            <TouchableOpacity onPress={handleCloseOrderConfirmation}>
                                <Text style={orderModalStyles.closeButton}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Order Details */}
                        <View style={orderModalStyles.detailsContainer}>
                            <View style={orderModalStyles.detailRow}>
                                <Text style={orderModalStyles.detailLabel}>Leverage</Text>
                                <Text style={orderModalStyles.detailValue}>{leverage}x</Text>
                            </View>

                            <View style={orderModalStyles.detailRow}>
                                <Text style={orderModalStyles.detailLabel}>Order Size</Text>
                                <Text style={orderModalStyles.detailValue}>${orderAmount.toFixed(2)}</Text>
                            </View>

                            <View style={orderModalStyles.detailRow}>
                                <Text style={orderModalStyles.detailLabel}>Position Size</Text>
                                <Text style={orderModalStyles.detailValue}>${notionalValue.toFixed(2)} ({baseAssetAmount.toFixed(4)} SOL)</Text>
                            </View>

                            <View style={orderModalStyles.detailRow}>
                                <Text style={orderModalStyles.detailLabel}>Est. Liquidation Price</Text>
                                <Text style={orderModalStyles.detailValue}>${estimatedLiquidationPrice}</Text>
                            </View>

                            <View style={orderModalStyles.detailRow}>
                                <Text style={orderModalStyles.detailLabel}>Fee Tier</Text>
                                <Text style={orderModalStyles.detailValue}>0.05% / -0.0025%</Text>
                            </View>

                            <View style={orderModalStyles.detailRow}>
                                <Text style={orderModalStyles.detailLabel}>Direction</Text>
                                <Text style={[
                                    orderModalStyles.detailValue,
                                    { color: isLong ? '#34C759' : '#FF3B30' }
                                ]}>
                                    {isLong ? 'LONG' : 'SHORT'}
                                </Text>
                            </View>
                        </View>

                        {/* Action Buttons */}
                        <View style={orderModalStyles.actionContainer}>
                            <TouchableOpacity
                                style={[
                                    orderModalStyles.placeOrderButton,
                                    { backgroundColor: isLong ? '#34C759' : '#FF3B30' },
                                    isProcessingOrder && { opacity: 0.7 }
                                ]}
                                onPress={handlePlaceOrder}
                                disabled={isProcessingOrder}
                            >
                                {isProcessingOrder ? (
                                    <ActivityIndicator color={COLORS.white} />
                                ) : (
                                    <Text style={orderModalStyles.placeOrderButtonText}>
                                        Place {isLong ? 'Long' : 'Short'} Order
                                    </Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0D1117',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 50,
        paddingHorizontal: 20,
        paddingBottom: 20,
    },
    backButton: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'flex-start',
    },
    headerTitle: {
        color: COLORS.white,
        fontSize: 18,
        fontWeight: 'bold',
    },
    content: {
        flex: 1,
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingBottom: 20,
    },
    leverageDisplay: {
        alignItems: 'center',
        marginVertical: 20,
    },
    leverageValue: {
        color: COLORS.white,
        fontSize: 72,
        fontWeight: '300',
    },
    leverageSubtext: {
        color: COLORS.greyMid,
        fontSize: 16,
        marginTop: 4,
    },
    sliderContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 20,
    },
    labelsContainer: {
        width: 50,
        height: '100%',
        position: 'relative',
    },
    leverageLabel: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '500',
        position: 'absolute',
    },
    sliderArea: {
        flex: 1,
        height: '100%',
        marginLeft: 10,
        position: 'relative',
    },
    scaleLine: {
        position: 'absolute',
        width: '100%',
    },
    sliderThumb: {
        position: 'absolute',
        right: 0,
        width: '85%',
        height: 50,
        borderRadius: 25,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 10,
    },
    thumbGradient: {
        width: '100%',
        height: '100%',
        borderRadius: 25,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#63D4FF',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.5,
        shadowRadius: 10,
        elevation: 8,
    },
    thumbText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
    },
    bottomSection: {
        paddingHorizontal: 20,
        paddingBottom: 40,
        paddingTop: 10,
    },
    continueButton: {
        paddingVertical: 16,
        borderRadius: 25,
        alignItems: 'center',
    },
    continueButtonText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: 'bold',
    },
});

const orderModalStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.95)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    container: {
        backgroundColor: '#0D1117',
        width: '90%',
        maxHeight: '80%',
        borderRadius: 20,
        padding: 20,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 30,
    },
    titleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    directionBadge: {
        width: 30,
        height: 30,
        borderRadius: 15,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    directionBadgeText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: 'bold',
    },
    title: {
        color: COLORS.white,
        fontSize: 20,
        fontWeight: 'bold',
    },
    closeButton: {
        color: COLORS.white,
        fontSize: 24,
        fontWeight: 'bold',
    },
    detailsContainer: {
        marginBottom: 30,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    },
    detailLabel: {
        color: COLORS.greyMid,
        fontSize: 16,
        fontWeight: '500',
    },
    detailValue: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
    },
    actionContainer: {
        paddingTop: 10,
    },
    placeOrderButton: {
        paddingVertical: 16,
        borderRadius: 25,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 8,
    },
    placeOrderButtonText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: 'bold',
    },
});

export default LeverageScreen; 