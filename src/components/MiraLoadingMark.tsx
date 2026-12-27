import React, { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
} from 'react-native';
import { useTheme } from '../theme/ThemeContext';

export function MiraLoadingMark() {
  const { colors } = useTheme();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 2200,
        easing: Easing.linear,
        isInteraction: false,
        useNativeDriver: true,
      }),
    );
    let pending = true;
    const update = (reduce: boolean) => {
      pending = false;
      animation.stop();
      animation.reset();
      if (!reduce) animation.start();
    };
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      update,
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(reduce => {
        if (pending) update(reduce);
      })
      .catch(() => {
        if (pending) update(true);
      });
    return () => {
      pending = false;
      subscription.remove();
      animation.stop();
    };
  }, [progress]);

  const inputRange = [0, 0.3, 0.65, 1];
  const firstPair = progress.interpolate({
    inputRange,
    outputRange: [24, 10, 5, 24],
  });
  const secondPair = progress.interpolate({
    inputRange,
    outputRange: [24, 10, 38, 24],
  });

  return (
    <View style={styles.mark}>
      <Animated.View
        style={[
          styles.shape,
          {
            backgroundColor: colors.primary,
            borderTopLeftRadius: firstPair,
            borderBottomRightRadius: firstPair,
            borderTopRightRadius: secondPair,
            borderBottomLeftRadius: secondPair,
            transform: [
              {
                rotate: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', '360deg'],
                }),
              },
              {
                scale: progress.interpolate({
                  inputRange,
                  outputRange: [1, 0.92, 1.04, 1],
                }),
              },
            ],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shape: { width: 48, height: 48 },
});
