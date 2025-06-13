import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  Linking,
  TouchableOpacity,
  Animated,
  TouchableWithoutFeedback,
  Dimensions,
} from 'react-native';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { FontAwesome5 } from '@expo/vector-icons';
import TokenImage from '@/shared/components/TokenImage';
import { getTransactionTokenInfo } from '@/shared/services/birdeyeBulkTokenService';
import { styles } from './ActionDetailModal.style';
import COLORS from '../../../../assets/colors';

const { height: screenHeight } = Dimensions.get('window');


export interface ActionDetailModalProps {
  visible: boolean;
  action: any; // Can be Action or GroupedSwapAction
  onClose: () => void;
  walletAddress?: string;
}

/**
 * Returns an accent color based on the action label.
 */
function getActionColor(actionLabel: string): string {
  const label = actionLabel.toLowerCase();
  if (label.includes('transfer')) {
    return COLORS.brandBlue; // Blue for transfers
  } else if (label.includes('swap')) {
    return '#9c27b0'; // Purple for swaps
  } else if (label.includes('buy')) {
    return '#4caf50'; // Green for buys
  } else if (label.includes('sell')) {
    return COLORS.errorRed; // Red for sells
  } else if (label.includes('stake')) {
    return '#ff9800'; // Orange for staking
  } else if (label.includes('nft')) {
    return '#673ab7'; // Deep purple for NFTs
  }
  return COLORS.greyMid; // Default grey for unknown actions
}

/**
 * Format lamports as SOL with appropriate decimal places.
 */
function formatSolAmount(lamports: number): string {
  return (lamports / 1_000_000_000).toFixed(4);
}

/**
 * Format date to a human-readable string.
 */
function formatDate(timestamp: number): string {
  const date = new Date(timestamp * 1000);
  return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
}

/**
 * Truncate address for display
 */
function truncateAddress(address: string): string {
  if (!address || address.length < 10) return address;
  return address.slice(0, 4) + '...' + address.slice(-4);
}

const ActionDetailModal: React.FC<ActionDetailModalProps> = ({
  visible,
  action,
  onClose,
  walletAddress,
}) => {
  // Early return BEFORE any hooks are called
  if (!action) return null;

  const [showInstructions, setShowInstructions] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);
  const [bulkTokenInfo, setBulkTokenInfo] = useState<Map<string, any>>(new Map());
  const [loadingTokenInfo, setLoadingTokenInfo] = useState(false);
  
  // Animation values for drag gesture
  const translateY = useRef(new Animated.Value(0)).current;
  const gestureRef = useRef<any>(null);
  
  // Modal height management - Fixed height calculation
  const maxHeight = screenHeight * 0.85; // Reduced from 0.9 to ensure it fits
  const snapPoints = [maxHeight * 0.4, maxHeight * 0.7, maxHeight]; // Snap to 40%, 70%, or 85%

  // Get Birdeye data if available
  const birdeyeData = action.birdeyeData;
  const isGroupedTransaction = action.enrichedData?.isGroupedTransaction;
  const isTransfer = action.enrichedType === 'TRANSFER' || action.tx_type === 'transfer';
  const isSwap = action.enrichedType === 'SWAP' || action.tx_type === 'swap';

  // Determine the action type
  let actionType = action.enrichedType || action.transactionType || action.type || 'Transaction';
  if (isGroupedTransaction) {
    actionType = 'Grouped Swap';
  } else {
    if (actionType === 'SWAP') actionType = 'Swap';
    if (actionType === 'TRANSFER') actionType = 'Transfer';
    if (actionType === 'TOKEN_TRANSFER') actionType = 'Token Transfer';
  }

  const accentColor = getActionColor(actionType);
  const signature = action.signature || '';
  const truncatedSignature = truncateAddress(signature);
  const fee = action.fee !== undefined ? formatSolAmount(action.fee) : '—';
  const date = action.timestamp ? formatDate(action.timestamp) : '—';
  const solscanURL = `https://solscan.io/tx/${signature}`;

  // Extract transaction details for both swaps and transfers
  const transactionDetails = useMemo(() => {
    if (isTransfer && action.enrichedData) {
      // Handle transfer transactions
      const { direction, amount, tokenSymbol, transferType, fromAddress, toAddress, counterparty } = action.enrichedData;
      const symbol = tokenSymbol || 'Unknown';
      const transferAmount = amount || 0;
      
      // For transfers, we show the token being transferred
      return {
        isTransfer: true,
        direction,
        fromAddress,
        toAddress,
        counterparty,
        transferInfo: {
          symbol,
          amount: transferAmount,
          transferType,
          usdValue: 0, // TODO: Calculate if price data available
          address: birdeyeData?.quote?.address || birdeyeData?.base?.address || '',
          decimals: action.enrichedData.decimals || 9,
        },
        dexInfo: {
          source: action.source || 'transfer',
          sourceName: 'Direct Transfer',
          blockTime: action.timestamp,
          txHash: signature,
        }
      };
    } else if (birdeyeData && isSwap) {
      // Handle swap transactions
      const { quote, base, source, base_price, quote_price, block_unix_time } = birdeyeData;
      
      return {
        isTransfer: false,
        inputToken: {
          symbol: base?.symbol || 'Unknown',
          address: base?.address || '',
          amount: Math.abs(base?.ui_amount || 0),
          rawAmount: Math.abs(base?.change_amount || 0),
          decimals: base?.decimals || 9,
          price: base?.price || base_price || 0,
          usdValue: Math.abs(base?.ui_amount || 0) * (base?.price || base_price || 0),
          isInput: base?.type_swap === 'from'
        },
        outputToken: {
          symbol: quote?.symbol || 'Unknown',
          address: quote?.address || '',
          amount: Math.abs(quote?.ui_amount || 0),
          rawAmount: Math.abs(quote?.change_amount || 0),
          decimals: quote?.decimals || 9,
          price: quote?.price || quote_price || 0,
          usdValue: Math.abs(quote?.ui_amount || 0) * (quote?.price || quote_price || 0),
          isOutput: quote?.type_swap === 'to'
        },
        dexInfo: {
          source: source,
          sourceName: source?.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()) || 'Unknown DEX',
          blockTime: block_unix_time,
          txHash: birdeyeData.tx_hash,
          poolAddress: birdeyeData.address || '',
        },
        priceInfo: {
          inputPrice: base?.price || base_price || 0,
          outputPrice: quote?.price || quote_price || 0,
          nearestInputPrice: base?.nearest_price || 0,
          nearestOutputPrice: quote?.nearest_price || 0,
        }
      };
    }
    
    return null;
  }, [birdeyeData, isTransfer, isSwap, action, signature]);

  // Load bulk token information (memoized to prevent infinite re-renders)
  const loadBulkTokenInfo = useCallback(async () => {
    if (!transactionDetails) return;
    
    setLoadingTokenInfo(true);
    try {
      let tokenAddresses: string[] = [];
      
      if (transactionDetails.isTransfer) {
        tokenAddresses = [transactionDetails.transferInfo?.address].filter(Boolean);
      } else {
        tokenAddresses = [
          transactionDetails.inputToken?.address,
          transactionDetails.outputToken?.address,
        ].filter(Boolean);
      }
      
      if (tokenAddresses.length > 0) {
        const tokenInfo = await getTransactionTokenInfo(tokenAddresses);
        setBulkTokenInfo(tokenInfo);
      }
    } catch (error) {
      console.warn('Failed to load bulk token info:', error);
    } finally {
      setLoadingTokenInfo(false);
    }
  }, [transactionDetails]);

  // Load token info when modal opens
  useEffect(() => {
    if (visible && transactionDetails) {
      loadBulkTokenInfo();
    }
  }, [visible, transactionDetails, loadBulkTokenInfo]);

  // Handle modal enter/exit animations
  useEffect(() => {
    if (visible) {
      // Start from bottom and slide up
      translateY.setValue(maxHeight);
      Animated.spring(translateY, {
        toValue: 0,
        tension: 100,
        friction: 8,
        useNativeDriver: false,
      }).start();
    } else {
      // Reset position when closed
      translateY.setValue(0);
    }
  }, [visible, maxHeight]);

  // Handle drag gesture - only allow downward dragging
  const onGestureEvent = Animated.event(
    [{ nativeEvent: { translationY: translateY } }],
    { 
      useNativeDriver: false,
      listener: (event: any) => {
        // Clamp translation to only allow downward movement
        const { translationY: newTranslationY } = event.nativeEvent;
        const clampedY = Math.max(0, newTranslationY);
        translateY.setValue(clampedY);
      }
    }
  );

  const onHandlerStateChange = (event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationY, velocityY } = event.nativeEvent;
      
      // Only allow dragging down (positive Y values)
      const clampedTranslationY = Math.max(0, translationY);
      
      // If dragged down significantly or fast velocity down, close modal
      if (clampedTranslationY > maxHeight * 0.3 || velocityY > 1000) {
        // Animate to close
        Animated.timing(translateY, {
          toValue: maxHeight,
          duration: 250,
          useNativeDriver: false,
        }).start(() => {
          onClose();
        });
      } else {
        // Snap back to position
        Animated.spring(translateY, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: false,
        }).start();
      }
    }
  };

  // Reset copied state when modal closes
  useEffect(() => {
    if (!visible) {
      setCopiedAddress(null);
      setCopied(false);
    }
  }, [visible]);

  const copyToClipboard = async (text: string, addressType: string) => {
    try {
      await Clipboard.setStringAsync(text);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      
      // Force state update by using a callback
      setCopiedAddress((prev) => {
        // Clear any existing timeout
        if (prev) {
          clearTimeout(prev as any);
        }
        return addressType;
      });

      // Set timeout to clear the copied state
      const timeoutId = setTimeout(() => {
        setCopiedAddress(null);
      }, 2000);

      // Store timeout ID in state to clear it if needed
      return timeoutId;
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
    }
  };

  const copySignature = async () => {
    if (signature) {
      await copyToClipboard(signature, 'signature');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const openSolscan = () => {
    Linking.openURL(solscanURL).catch(err =>
      console.error('Failed to open Solscan:', err),
    );
  };

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.overlay}>
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>
        
        <PanGestureHandler
          ref={gestureRef}
          onGestureEvent={onGestureEvent}
          onHandlerStateChange={onHandlerStateChange}
        >
          <Animated.View 
            style={[
              styles.modalContainer,
              {
                maxHeight,
                transform: [{ translateY }],
              }
            ]}
          >
            {/* Draggable Handle */}
            <View style={styles.handleBar} />

              {/* Header */}
              <View style={styles.header}>
                <Text style={styles.headerTitle}>Transaction Details</Text>
              </View>

              <ScrollView
                style={[styles.content, { maxHeight: maxHeight - 100 }]} // Fixed height to prevent cut-off
                contentContainerStyle={{ paddingBottom: 40 }} // Add bottom padding
                showsVerticalScrollIndicator={false}>
                {/* Transaction Type Banner */}
                <View
                  style={[
                    styles.typeBanner,
                    { backgroundColor: `${accentColor}20` },
                  ]}>
                  <View
                    style={[
                      styles.iconContainer,
                      { backgroundColor: `${accentColor}40` },
                    ]}>
                    <FontAwesome5
                      name={
                        actionType.toLowerCase().includes('transfer')
                          ? 'exchange-alt'
                          : actionType.toLowerCase().includes('swap')
                            ? 'sync-alt'
                            : 'receipt'
                      }
                      size={16}
                      color={accentColor}
                    />
                  </View>
                  <View style={styles.typeInfo}>
                    <Text style={[styles.typeTitle, { color: accentColor }]}>
                      {actionType}
                    </Text>
                    <Text style={styles.dateText}>{date}</Text>
                  </View>
                </View>

                {/* Transfer Details */}
                {transactionDetails?.isTransfer && transactionDetails.transferInfo && (
                  <View style={styles.transactionSection}>
                    <View style={styles.swapFlowContainer}>
                      <View style={styles.tokenSection}>
                        <View style={styles.tokenHeader}>
                          <TokenImage
                            tokenAddress={transactionDetails.transferInfo.address}
                            symbol={transactionDetails.transferInfo.symbol}
                            size={32}
                          />
                          <View style={styles.tokenInfo}>
                            <Text style={styles.tokenSymbol}>
                              {transactionDetails.transferInfo.symbol}
                            </Text>
                            <Text style={[
                              styles.tokenAction,
                              { 
                                color: transactionDetails.direction === 'IN' 
                                  ? COLORS.brandPrimary 
                                  : COLORS.errorRed 
                              }
                            ]}>
                              {transactionDetails.direction === 'IN' ? 'Received' : 'Sent'}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.tokenAmounts}>
                          <Text style={[
                            styles.tokenAmount,
                            { 
                              color: transactionDetails.direction === 'IN' 
                                ? COLORS.brandPrimary 
                                : COLORS.errorRed 
                            }
                          ]}>
                            {transactionDetails.direction === 'IN' ? '+' : '-'}
                            {transactionDetails.transferInfo.amount.toFixed(4)}
                          </Text>
                          {transactionDetails.transferInfo.usdValue > 0 && (
                            <Text style={styles.tokenUsdValue}>
                              ${transactionDetails.transferInfo.usdValue.toFixed(2)}
                            </Text>
                          )}
                          <Text style={styles.tokenPrice}>
                            {transactionDetails.transferInfo.transferType === 'SOL' ? 'SOL Transfer' : 'Token Transfer'}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Transfer Address Information */}
                    {(transactionDetails.fromAddress || transactionDetails.toAddress) && (
                      <View style={styles.dexSection}>
                        <Text style={styles.sectionSubtitle}>Transfer Details</Text>
                        <View style={styles.dexInfoContainer}>
                          {transactionDetails.fromAddress && (
                            <View style={styles.dexInfoRow}>
                              <Text style={styles.dexLabel}>From</Text>
                              <TouchableOpacity
                                onPress={() => copyToClipboard(transactionDetails.fromAddress, 'from')}
                                style={styles.addressContainer}
                              >
                                <Text style={[styles.dexValue, { color: COLORS.brandBlue }]}>
                                  {transactionDetails.fromAddress === walletAddress 
                                    ? `${truncateAddress(transactionDetails.fromAddress)} (You)` 
                                    : truncateAddress(transactionDetails.fromAddress)
                                  }
                                </Text>
                                <FontAwesome5
                                  name={copiedAddress === 'from' ? 'check' : 'copy'}
                                  size={12}
                                  color={copiedAddress === 'from' ? '#4caf50' : COLORS.brandBlue}
                                  style={styles.copyIcon}
                                />
                              </TouchableOpacity>
                            </View>
                          )}
                          {transactionDetails.toAddress && (
                            <View style={styles.dexInfoRow}>
                              <Text style={styles.dexLabel}>To</Text>
                              <TouchableOpacity
                                onPress={() => copyToClipboard(transactionDetails.toAddress, 'to')}
                                style={styles.addressContainer}
                              >
                                <Text style={[styles.dexValue, { color: COLORS.brandBlue }]}>
                                  {transactionDetails.toAddress === walletAddress 
                                    ? `${truncateAddress(transactionDetails.toAddress)} (You)` 
                                    : truncateAddress(transactionDetails.toAddress)
                                  }
                                </Text>
                                <FontAwesome5
                                  name={copiedAddress === 'to' ? 'check' : 'copy'}
                                  size={12}
                                  color={copiedAddress === 'to' ? '#4caf50' : COLORS.brandBlue}
                                  style={styles.copyIcon}
                                />
                              </TouchableOpacity>
                            </View>
                          )}
                        </View>
                      </View>
                    )}
                  </View>
                )}

                {/* Swap Details */}
                {transactionDetails && !transactionDetails.isTransfer && transactionDetails.inputToken && transactionDetails.outputToken && (
                  <View style={styles.transactionSection}>
                    {/* Swap Flow Visual */}
                    <View style={styles.swapFlowContainer}>
                      <View style={styles.tokenSection}>
                        <View style={styles.tokenHeader}>
                          <TokenImage
                            tokenAddress={transactionDetails.inputToken.address}
                            symbol={transactionDetails.inputToken.symbol}
                            size={32}
                          />
                          <View style={styles.tokenInfo}>
                            <Text style={styles.tokenSymbol}>
                              {transactionDetails.inputToken.symbol}
                            </Text>
                            <Text style={styles.tokenAction}>Paid</Text>
                          </View>
                        </View>
                        <View style={styles.tokenAmounts}>
                          <Text style={styles.tokenAmount}>
                            {(transactionDetails.inputToken.amount || 0).toFixed(4)}
                          </Text>
                          <Text style={styles.tokenUsdValue}>
                            ${(transactionDetails.inputToken.usdValue || 0).toFixed(2)}
                          </Text>
                          <Text style={styles.tokenPrice}>
                            @ ${(transactionDetails.inputToken.price || 0).toFixed(6)}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.swapArrowContainer}>
                        <FontAwesome5
                          name="arrow-right"
                          size={16}
                          color={COLORS.brandPrimary}
                        />
                      </View>

                      <View style={styles.tokenSection}>
                        <View style={styles.tokenHeader}>
                          <TokenImage
                            tokenAddress={transactionDetails.outputToken.address}
                            symbol={transactionDetails.outputToken.symbol}
                            size={32}
                          />
                          <View style={styles.tokenInfo}>
                            <Text style={styles.tokenSymbol}>
                              {transactionDetails.outputToken.symbol}
                            </Text>
                            <Text style={[styles.tokenAction, { color: COLORS.brandPrimary }]}>
                              Received
                            </Text>
                          </View>
                        </View>
                        <View style={styles.tokenAmounts}>
                          <Text style={[styles.tokenAmount, { color: COLORS.brandPrimary }]}>
                            {(transactionDetails.outputToken.amount || 0).toFixed(4)}
                          </Text>
                          <Text style={styles.tokenUsdValue}>
                            ${(transactionDetails.outputToken.usdValue || 0).toFixed(2)}
                          </Text>
                          <Text style={styles.tokenPrice}>
                            @ ${(transactionDetails.outputToken.price || 0).toFixed(6)}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* DEX Information for Swaps */}
                    <View style={styles.dexSection}>
                      <Text style={styles.sectionSubtitle}>Exchange Information</Text>
                      <View style={styles.dexInfoContainer}>
                        <View style={styles.dexInfoRow}>
                          <Text style={styles.dexLabel}>Source</Text>
                          <Text style={styles.dexValue}>
                            {transactionDetails.dexInfo.sourceName || 'Direct Swap'}
                          </Text>
                        </View>
                        {transactionDetails.dexInfo.poolAddress && (
                          <View style={styles.dexInfoRow}>
                            <Text style={styles.dexLabel}>Pool Address</Text>
                            <TouchableOpacity
                              onPress={() => copyToClipboard(transactionDetails.dexInfo.poolAddress, 'pool')}
                              style={styles.addressContainer}
                            >
                              <Text style={[styles.dexValue, { color: COLORS.brandBlue }]}>
                                {truncateAddress(transactionDetails.dexInfo.poolAddress)}
                              </Text>
                              <FontAwesome5
                                name={copiedAddress === 'pool' ? 'check' : 'copy'}
                                size={12}
                                color={copiedAddress === 'pool' ? '#4caf50' : COLORS.brandBlue}
                                style={styles.copyIcon}
                              />
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    </View>

                    {/* Price Analytics for Swaps */}
                    {transactionDetails.priceInfo && (
                      <View style={styles.priceSection}>
                        <Text style={styles.sectionSubtitle}>Price Information</Text>
                        <View style={styles.priceGrid}>
                          <View style={styles.priceItem}>
                            <Text style={styles.priceLabel}>
                              {transactionDetails.inputToken.symbol} Price
                            </Text>
                            <Text style={styles.priceValue}>
                              ${(transactionDetails.priceInfo.inputPrice || 0).toFixed(6)}
                            </Text>
                          </View>
                          <View style={styles.priceItem}>
                            <Text style={styles.priceLabel}>
                              {transactionDetails.outputToken.symbol} Price
                            </Text>
                            <Text style={styles.priceValue}>
                              ${(transactionDetails.priceInfo.outputPrice || 0).toFixed(6)}
                            </Text>
                          </View>
                        </View>
                      </View>
                    )}
                  </View>
                )}

                {/* Grouped Transaction Info */}
                {isGroupedTransaction && (
                  <View style={styles.groupedInfo}>
                    <Text style={styles.groupedTitle}>
                      Grouped Transaction
                    </Text>
                    <Text style={styles.groupedDescription}>
                      This transaction was created by grouping {action.enrichedData?.originalSwapsCount || 'multiple'} related swaps to show your net intent: {action.enrichedData?.netIntent}
                    </Text>
                  </View>
                )}

                {/* Transaction Details */}
                <View style={styles.detailsSection}>
                  <Text style={styles.sectionTitle}>Details</Text>

                  {/* Fee */}
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Fee</Text>
                    <Text style={styles.detailValue}>{fee} SOL</Text>
                  </View>

                  {/* Pool/Program Address from Birdeye */}
                  {transactionDetails?.dexInfo?.poolAddress && (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Pool Address</Text>
                      <TouchableOpacity
                        onPress={() => copyToClipboard(transactionDetails.dexInfo.poolAddress, 'pool')}
                        style={styles.addressContainer}
                      >
                        <Text style={[styles.detailValue, { color: COLORS.brandBlue }]}>
                          {truncateAddress(transactionDetails.dexInfo.poolAddress)}
                        </Text>
                        <FontAwesome5
                          name={copiedAddress === 'pool' ? 'check' : 'copy'}
                          size={12}
                          color={copiedAddress === 'pool' ? '#4caf50' : COLORS.brandBlue}
                          style={styles.copyIcon}
                        />
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* DEX Source */}
                  {transactionDetails?.dexInfo?.sourceName && (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Exchange</Text>
                      <Text style={styles.detailValue}>
                        {transactionDetails.dexInfo.sourceName}
                      </Text>
                    </View>
                  )}

                  {/* Signature with copy button */}
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Signature</Text>
                    <View style={styles.signatureContainer}>
                      <Text style={styles.detailValue}>
                        {truncatedSignature}
                      </Text>
                      <TouchableOpacity
                        onPress={copySignature}
                        style={styles.copyButton}>
                        <FontAwesome5
                          name={copied ? 'check' : 'copy'}
                          size={14}
                          color={copied ? '#4caf50' : COLORS.brandBlue}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Slot */}
                  {action.slot && (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Slot</Text>
                      <Text style={styles.detailValue}>{action.slot}</Text>
                    </View>
                  )}
                </View>

                {/* View on Solscan Button */}
                <TouchableOpacity
                  onPress={openSolscan}
                  style={styles.solscanButton}
                  activeOpacity={0.8}>
                  <FontAwesome5
                    name="external-link-alt"
                    size={14}
                    color={COLORS.brandBlue}
                    style={styles.solscanIcon}
                  />
                  <Text style={styles.solscanText}>View on Solscan</Text>
                </TouchableOpacity>

                {/* Instructions Section */}
                {action.instructions && action.instructions.length > 0 && (
                  <View style={styles.instructionsContainer}>
                    <View style={styles.instructionHeader}>
                      <Text style={styles.sectionTitle}>Instructions</Text>
                      <TouchableOpacity
                        onPress={() => setShowInstructions(!showInstructions)}
                        style={styles.toggleButton}>
                        <Text style={styles.toggleButtonText}>
                          {showInstructions ? 'Hide' : 'Show'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {showInstructions && (
                      <View style={styles.instructionsList}>
                        {action.instructions.map((instr: any, idx: number) => (
                          <View key={idx} style={styles.instructionItem}>
                            <Text style={styles.instructionProgram}>
                              Program:{' '}
                              {instr.programId || instr.program || 'Unknown'}
                            </Text>
                            <View style={styles.instructionData}>
                              <Text style={styles.instructionDataText}>
                                {JSON.stringify(instr.data || instr, null, 2)}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                )}
              </ScrollView>
            </Animated.View>
          </PanGestureHandler>
        </View>
    </Modal>
  );
};

export default ActionDetailModal;
