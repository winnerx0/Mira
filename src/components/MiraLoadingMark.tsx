import React, { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../theme/ThemeContext';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const length = 2 * Math.PI * 33;

export function MiraLoadingMark() {
  const { colors } = useTheme();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, {
          toValue: 1,
          duration: 1100,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.delay(450),
        Animated.timing(progress, {
          toValue: 0,
          duration: 220,
          useNativeDriver: false,
        }),
      ]),
    );
    let active = true;
    const update = (reduce: boolean) => {
      animation.stop();
      progress.setValue(reduce ? 1 : 0);
      if (!reduce) animation.start();
    };
    AccessibilityInfo.isReduceMotionEnabled()
      .then(reduce => {
        if (active) update(reduce);
      })
      .catch(() => {
        if (active) update(true);
      });
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      update,
    );
    return () => {
      active = false;
      subscription.remove();
      animation.stop();
    };
  }, [progress]);
  return (
    <View style={styles.mark}>
      <Svg width={76} height={76} style={StyleSheet.absoluteFill}>
        <AnimatedCircle
          cx={38}
          cy={38}
          r={33}
          rotation={-90}
          originX={38}
          originY={38}
          fill="none"
          stroke={colors.primary}
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray={[length, length]}
          strokeDashoffset={progress.interpolate({
            inputRange: [0, 0.22, 1],
            outputRange: [length, length, 0],
          })}
        />
      </Svg>
      <Animated.View
        style={{
          opacity: progress.interpolate({
            inputRange: [0, 0.48, 1],
            outputRange: [0, 1, 1],
          }),
          transform: [
            {
              scale: progress.interpolate({
                inputRange: [0, 0.48, 0.72, 1],
                outputRange: [0, 1.08, 1, 1],
              }),
            },
          ],
        }}
      >
        <Text style={[styles.letter, { color: colors.primary }]}>M</Text>
      </Animated.View>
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
  letter: {
    fontFamily: 'serif',
    fontWeight: '900',
    fontStyle: 'italic',
    fontSize: 46,
    includeFontPadding: false,
  },
});
