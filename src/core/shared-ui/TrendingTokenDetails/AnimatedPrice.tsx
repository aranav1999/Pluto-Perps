import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Animated, Easing } from 'react-native';
import { styles } from './TokenDetailsSheet.styles';

interface AnimatedPriceProps {
  value: number;
  style?: any;
}

interface AnimatedDigitProps {
  digit: string;
  index: number;
  style?: any;
}

const AnimatedDigit: React.FC<AnimatedDigitProps> = ({ digit, index, style }) => {
  const animatedValue = useRef(new Animated.Value(0)).current;
  const [currentDigit, setCurrentDigit] = useState(digit);
  const [nextDigit, setNextDigit] = useState(digit);
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    if (digit !== currentDigit) {
      setNextDigit(digit);
      setIsAnimating(true);

      // Reset animation value
      animatedValue.setValue(0);

      // Start roll-down animation
      Animated.timing(animatedValue, {
        toValue: 1,
        duration: 300,
        easing: Easing.bezier(0.25, 0.46, 0.45, 0.94), // Smooth cubic-bezier
        useNativeDriver: true,
      }).start(() => {
        setCurrentDigit(digit);
        setIsAnimating(false);
      });
    } else {
      setIsAnimating(false);
    }
  }, [digit, currentDigit, animatedValue]);

  // Animation interpolations - Slightly increased vertical movement
  const currentTranslateY = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -12],
  });

  const nextTranslateY = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [12, 0],
  });

  // Smooth opacity dissolve
  const currentOpacity = animatedValue.interpolate({
    inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1],
    outputRange: [1, 0.9, 0.7, 0.4, 0.1, 0],
  });

  const nextOpacity = animatedValue.interpolate({
    inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1],
    outputRange: [0, 0.1, 0.4, 0.7, 0.9, 1],
  });

  // Smooth scaling animation for rolling effect
  const currentScale = animatedValue.interpolate({
    inputRange: [0, 0.3, 0.7, 1],
    outputRange: [1, 0.95, 0.85, 0.75],
  });

  const nextScale = animatedValue.interpolate({
    inputRange: [0, 0.3, 0.7, 1],
    outputRange: [0.75, 0.85, 0.95, 1],
  });

  const currentScaleY = animatedValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.92, 0.8],
  });

  const nextScaleY = animatedValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.8, 0.92, 1],
  });

  return (
    <View style={{ position: 'relative', overflow: 'hidden', height: 50, justifyContent: 'center', minWidth: 24, width: 24 }}>
      {!isAnimating ? (
        // Static digit when not animating
        <View style={{ justifyContent: 'center', alignItems: 'center', flex: 1, paddingVertical: 6 }}>
          <Text style={style}>{currentDigit}</Text>
        </View>
      ) : (
        <>
          {/* Current digit with multi-layer blur */}
          <Animated.View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              justifyContent: 'center',
              alignItems: 'center',
              paddingVertical: 6,
              transform: [
                { translateY: currentTranslateY },
              ],
              opacity: currentOpacity,
            }}
          >
            {/* Blur layer 1 */}
            <Animated.Text style={[style, {
              position: 'absolute',
              opacity: 0.3,
              transform: [
                { translateX: 0.3 },
                { scale: currentScale },
                { scaleY: currentScaleY }
              ]
            }]}>
              {currentDigit}
            </Animated.Text>
            {/* Blur layer 2 */}
            <Animated.Text style={[style, {
              position: 'absolute',
              opacity: 0.2,
              transform: [
                { translateX: -0.3 },
                { scale: currentScale },
                { scaleY: currentScaleY }
              ]
            }]}>
              {currentDigit}
            </Animated.Text>
            {/* Main text */}
            <Animated.Text style={[style, {
              transform: [
                { scale: currentScale },
                { scaleY: currentScaleY }
              ]
            }]}>
              {currentDigit}
            </Animated.Text>
          </Animated.View>

          {/* Next digit with multi-layer blur */}
          <Animated.View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              justifyContent: 'center',
              alignItems: 'center',
              paddingVertical: 6,
              transform: [
                { translateY: nextTranslateY },
              ],
              opacity: nextOpacity,
            }}
          >
            {/* Blur layer 1 */}
            <Animated.Text style={[style, {
              position: 'absolute',
              opacity: 0.3,
              transform: [
                { translateX: 0.3 },
                { scale: nextScale },
                { scaleY: nextScaleY }
              ]
            }]}>
              {nextDigit}
            </Animated.Text>
            {/* Blur layer 2 */}
            <Animated.Text style={[style, {
              position: 'absolute',
              opacity: 0.2,
              transform: [
                { translateX: -0.3 },
                { scale: nextScale },
                { scaleY: nextScaleY }
              ]
            }]}>
              {nextDigit}
            </Animated.Text>
            {/* Main text */}
            <Animated.Text style={[style, {
              transform: [
                { scale: nextScale },
                { scaleY: nextScaleY }
              ]
            }]}>
              {nextDigit}
            </Animated.Text>
          </Animated.View>
        </>
      )}
    </View>
  );
};

const AnimatedPrice: React.FC<AnimatedPriceProps> = ({ value, style }) => {
  // Format the price with subscript notation for leading zeros
  const formatPrice = (price: number): string => {
    if (isNaN(price) || price === null || price === undefined) {
      return '0.00';
    }

    // For values >= 1, use standard formatting
    if (price >= 1) {
      return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      }).format(price);
    }

    // For values < 1, check for leading zeros after decimal
    const priceStr = price.toString();
    const decimalIndex = priceStr.indexOf('.');

    if (decimalIndex === -1) {
      return priceStr;
    }

    const afterDecimal = priceStr.substring(decimalIndex + 1);
    let leadingZeros = 0;

    // Count leading zeros after decimal point
    for (let i = 0; i < afterDecimal.length; i++) {
      if (afterDecimal[i] === '0') {
        leadingZeros++;
      } else {
        break;
      }
    }

    // If there are 3 or more leading zeros, use subscript notation
    if (leadingZeros >= 3) {
      const significantDigits = afterDecimal.substring(leadingZeros);
      // Take first 4-6 significant digits depending on the value
      const displayDigits = significantDigits.substring(0, leadingZeros >= 5 ? 4 : 5);
      return `0.0${leadingZeros}${displayDigits}`;
    } else {
      // Use standard formatting for values with fewer leading zeros
      if (price < 0.01) {
        return new Intl.NumberFormat('en-US', {
          minimumFractionDigits: 6,
          maximumFractionDigits: 6,
        }).format(price);
      } else {
        return new Intl.NumberFormat('en-US', {
          minimumFractionDigits: 4,
          maximumFractionDigits: 4,
        }).format(price);
      }
    }
  };

  const formattedPrice = formatPrice(value);
  const priceChars = formattedPrice.split('');

  // Determine which character index should be subscript
  const getSubscriptIndex = (): number => {
    // Check if the format is "0.0{number}{digits}"
    if (priceChars.length >= 4 &&
      priceChars[0] === '0' &&
      priceChars[1] === '.' &&
      priceChars[2] === '0' &&
      /\d/.test(priceChars[3])) {
      // The digit at index 3 should be subscript if it's >= 3 (indicating leading zeros count)
      const digit = parseInt(priceChars[3]);
      if (digit >= 3) {
        return 3;
      }
    }
    return -1;
  };

  const subscriptIndex = getSubscriptIndex();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', height: 50 }}>
      <View style={{ height: 50, justifyContent: 'center', paddingVertical: 6 }}>
        <Text style={style}>$</Text>
      </View>
      {priceChars.map((char, index) => {
        // Check if this is the subscript digit
        if (index === subscriptIndex) {
          return (
            <View key={`subscript-${index}`} style={{ height: 50, justifyContent: 'center', paddingVertical: 6 }}>
              <Text style={[style, { fontSize: style?.fontSize ? style.fontSize * 0.6 : 14, alignSelf: 'flex-end', marginBottom: -12 }]}>{char}</Text>
            </View>
          );
        }
        // For regular digits, use animated digit
        else if (/\d/.test(char)) {
          return (
            <AnimatedDigit
              key={`digit-${index}`}
              digit={char}
              index={index}
              style={style}
            />
          );
        } else {
          return (
            <View key={`static-${index}`} style={{ height: 50, justifyContent: 'center', paddingVertical: 6 }}>
              <Text style={style}>{char}</Text>
            </View>
          );
        }
      })}
    </View>
  );
};

export default AnimatedPrice; 