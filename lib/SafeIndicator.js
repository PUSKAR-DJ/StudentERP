// lib/SafeIndicator.js
//
// Workaround: React Native 0.86.0 + Fabric contains:
// 1. A native Android NullPointerException crash on default ActivityIndicator.
// 2. A native Android rendering bug where circles with multi-color borders
//    are drawn incorrectly or fail to render (show up blank) under Fabric.
//
// This is a pure-JS custom dot-orbit spinner that works 100% reliably
// across both iOS and Android Fabric architectures, and looks extremely premium.

import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing, StyleSheet } from 'react-native';

export default function SafeIndicator({ size = 36, color = '#3b82f6' }) {
  const spinValue = useRef(new Animated.Value(0)).current;

  // Resolve size string (e.g. 'small', 'large') to numbers to prevent NaN style dimensions
  let numericSize = 36;
  if (size === 'small') {
    numericSize = 24;
  } else if (size === 'large') {
    numericSize = 48;
  } else if (typeof size === 'number') {
    numericSize = size;
  }

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    animation.start();

    return () => {
      animation.stop();
    };
  }, [spinValue]);

  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const dotSize = Math.max(5, numericSize * 0.22);
  const halfSize = numericSize / 2;
  const halfDot = dotSize / 2;

  return (
    <View style={[styles.container, { width: numericSize, height: numericSize }]}>
      <Animated.View
        style={[
          styles.orbit,
          {
            width: numericSize,
            height: numericSize,
            transform: [{ rotate: spin }],
          },
        ]}
      >
        {/* Dot 1 - Top (Full Opacity) */}
        <View
          style={[
            styles.dot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: halfDot,
              backgroundColor: color,
              left: halfSize - halfDot,
              top: 0,
              opacity: 1.0,
            },
          ]}
        />
        {/* Dot 2 - Right (Medium Opacity) */}
        <View
          style={[
            styles.dot,
            {
              width: dotSize * 0.85,
              height: dotSize * 0.85,
              borderRadius: halfDot,
              backgroundColor: color,
              right: 0,
              top: halfSize - halfDot,
              opacity: 0.7,
            },
          ]}
        />
        {/* Dot 3 - Bottom (Fading Opacity) */}
        <View
          style={[
            styles.dot,
            {
              width: dotSize * 0.7,
              height: dotSize * 0.7,
              borderRadius: halfDot,
              backgroundColor: color,
              left: halfSize - halfDot,
              bottom: 0,
              opacity: 0.4,
            },
          ]}
        />
        {/* Dot 4 - Left (Low Opacity) */}
        <View
          style={[
            styles.dot,
            {
              width: dotSize * 0.55,
              height: dotSize * 0.55,
              borderRadius: halfDot,
              backgroundColor: color,
              left: 0,
              top: halfSize - halfDot,
              opacity: 0.15,
            },
          ]}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
  },
  orbit: {
    position: 'relative',
  },
  dot: {
    position: 'absolute',
  },
});
