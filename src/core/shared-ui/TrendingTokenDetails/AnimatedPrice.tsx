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
  // Use the same formatting function as the header
  const formatPriceWithSubscript = (price: number): string => {
    if (isNaN(price) || price === null || price === undefined) {
      return '0.00';
    }
    
    if (price >= 0.01) {
        return price.toLocaleString('en-US', { 
            minimumFractionDigits: 2, 
            maximumFractionDigits: price > 1 ? 2 : 4
        });
    }
    
    if (price > 0 && price < 0.01) {
        const str = price.toString();
        const match = str.match(/^0\.0*(\d+)/);
        if (match) {
            const decimalPart = str.split('.')[1];
            if (!decimalPart) return price.toFixed(6);
            const leadingZeros = decimalPart.match(/^0*/)?.[0]?.length || 0;
            const significantDigits = match[1];
            
            const subscriptMap: { [key: string]: string } = {
                '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
                '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉'
            };
            
            if (leadingZeros > 2) {
                const subscriptZeros = leadingZeros.toString().split('').map(d => subscriptMap[d]).join('');
                const displayDigits = significantDigits.substring(0, 4); // Show up to 4 significant digits
                return `0.0${subscriptZeros}${displayDigits}`;
            }
        }
    }
    
    return price.toFixed(6);
  };

  const formattedPrice = formatPriceWithSubscript(value);
  const priceChars = formattedPrice.split('');

  // Find indices of Unicode subscript characters
  const getSubscriptIndices = (): number[] => {
    const subscriptChars = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
    const indices: number[] = [];
    
    priceChars.forEach((char, index) => {
      if (subscriptChars.includes(char)) {
        indices.push(index);
      }
    });
    
    return indices;
  };

  const subscriptIndices = getSubscriptIndices();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', height: 50 }}>
      <View style={{ height: 50, justifyContent: 'center', paddingVertical: 6 }}>
        <Text style={style}>$</Text>
      </View>
      {priceChars.map((char, index) => {
        // Check if this is a subscript character
        if (subscriptIndices.includes(index)) {
          return (
            <View key={`subscript-${index}`} style={{ height: 50, justifyContent: 'center', paddingVertical: 6 }}>
              <Text style={[style, { fontSize: style?.fontSize ? style.fontSize * 0.75 : 18, alignSelf: 'flex-end', marginBottom: -8 }]}>{char}</Text>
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