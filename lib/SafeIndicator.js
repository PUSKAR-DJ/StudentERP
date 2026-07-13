// lib/SafeIndicator.js
//
// Bug workaround: React Native 0.86.0 + Fabric contains a native bug on Android
// where the default ActivityIndicator crashes the app with a NullPointerException in:
// ReactProgressBarViewManager.measure(localData).
//
// This is a pure JS replacement using Animated that creates a beautiful,
// premium-looking rotating circle spinner with NO native Android ProgressBar dependencies.

import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing, StyleSheet } from 'react-native';

export default function SafeIndicator({ size = 36, color = '#3b82f6' }) {
  const spinValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let isMounted = true;
    
    const startAnimation = () => {
      spinValue.setValue(0);
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && isMounted) {
          startAnimation();
        }
      });
    };

    startAnimation();

    return () => {
      isMounted = false;
      spinValue.stopAnimation();
    };
  }, [spinValue]);

  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  // Scale dimensions based on requested size
  const indicatorSize = size;
  const borderWidth = Math.max(2, size * 0.1);

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.spinner,
          {
            width: indicatorSize,
            height: indicatorSize,
            borderRadius: indicatorSize / 2,
            borderWidth: borderWidth,
            borderColor: 'rgba(59, 130, 246, 0.15)',
            borderTopColor: color,
            transform: [{ rotate: spin }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 8,
  },
  spinner: {
    borderStyle: 'solid',
  },
});
