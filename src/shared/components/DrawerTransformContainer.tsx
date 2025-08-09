/**
 * DrawerTransformContainer - Applies 3D push back effect to app content
 * 
 * This component wraps the main app content and applies a 3D transform
 * effect when any BaseDrawer is visible, creating a beautiful push back animation.
 */

import React from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useDrawerContext } from '../contexts/DrawerContext';

interface DrawerTransformContainerProps {
  children: React.ReactNode;
}

export const DrawerTransformContainer: React.FC<DrawerTransformContainerProps> = ({ 
  children 
}) => {
  const { animationValues } = useDrawerContext();
  const { scale, rotateX, opacity } = animationValues;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [
            { scale },
            { 
              perspective: 1000,
            },
            {
              rotateX: rotateX.interpolate({
                inputRange: [0, 10],
                outputRange: ['0deg', '10deg'],
              }),
            },
          ],
          opacity,
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default DrawerTransformContainer;
